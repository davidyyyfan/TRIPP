import { Peer } from 'peerjs'
import { uid } from './trips.js'
import { validate } from './local.js'
import { cleanProfile } from './avatars.js'
const secret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => v.toString(16).padStart(2, '0')).join('')
const config = { secure: true, debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } }
const err = '协作连接不可用。请确认双方保持在线、使用最新邀请码，或改用其他网络。'
const safe = (t) => {
  const r = structuredClone(t)
  for (const e of [...r.data.bookings, ...r.data.notes]) delete e.file
  delete r.links
  return r
}
const wait = (fn, ms = 23000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(err)), ms)
    fn(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
async function openPeer() {
  const p = new Peer(uid(), config)
  try {
    await wait((ok, no) => {
      p.once('open', ok)
      p.once('error', () => no(Error(err)))
    }, 16000)
    return p
  } catch (e) {
    p.destroy()
    throw e
  }
}
async function send(c, msg) {
  if (!c.open) throw Error(err)
  await c.send(JSON.stringify(msg))
}
function decode(raw) {
  if (typeof raw !== 'string' || raw.length > 1900000) throw Error('协作请求过大或格式错误。')
  return JSON.parse(raw)
}
export async function hostRoom({ load, save, onStatus, profile, onRoster = () => {} }) {
  const p = await openPeer(),
    peers = new Map(),
    members = new Map(),
    links = { editor: null, viewer: null }
  let done = false
  let me = cleanProfile(profile || { id: uid(), name: '发起人' })
  const announce = () => {
    if (done) return
    const people = [{ ...me, role: 'owner' }, ...Array.from(peers, ([c, role]) => ({ ...members.get(c), role }))]
    onRoster(people)
    for (const c of peers.keys()) send(c, { type: 'roster', people }).catch(() => c.close())
  }
  const broadcast = (trip) => {
    for (const [c, role] of peers) send(c, { type: 'sync', trip: { ...safe(trip), role } }).catch(() => c.close())
  }
  p.on('connection', (c) => {
    if (done || peers.size >= 12) {
      c.close()
      return
    }
    let joining = false,
      identified = false
    const timer = setTimeout(() => {
      if (!peers.has(c)) c.close()
    }, 22000)
    c.on('close', () => {
      clearTimeout(timer)
      members.delete(c)
      if (peers.delete(c) && !done) {
        onStatus()
        announce()
      }
    })
    c.on('error', () => c.close())
    c.on('data', async (raw) => {
      let m
      try {
        m = decode(raw)
        if (!peers.has(c)) {
          if (joining) return
          joining = true
          const role = Object.keys(links).find((x) => links[x] && links[x] === m.secret)
          if (!role || done || m.type !== 'join' || peers.size >= 12) {
            await send(c, { type: 'expired' })
            setTimeout(() => c.close(), 500)
            return
          }
          const trip = safe(await load())
          if (done || !c.open || links[role] !== m.secret || peers.size >= 12) return c.close()
          peers.set(c, role)
          members.set(c, cleanProfile({ id: uid(), name: '旅伴' }))
          clearTimeout(timer)
          onStatus()
          await send(c, { type: 'welcome', trip: { ...trip, role } })
          announce()
          return
        }
        const role = peers.get(c)
        if (!done && m.type === 'profile') {
          const next = cleanProfile(m.profile || {})
          const previous = members.get(c)
          // A profile can change its appearance but never its access level.
          if (
            identified ||
            !next.id ||
            me.id === next.id ||
            Array.from(members).some(([other, v]) => c !== other && v.id === next.id)
          )
            next.id = previous.id
          identified = true
          members.set(c, next)
          announce()
          return
        }
        if (done || m.type !== 'save' || role !== 'editor') throw Error('未获得编辑权限。')
        const next = validate(m.data)
        for (const e of [...next.bookings, ...next.notes]) delete e.file
        const value = await save(
          m.version,
          next,
          identified
            ? members.get(c)
            : cleanProfile({ id: members.get(c).id, name: String(m.actor || '旅伴').slice(0, 26) }),
          String(m.summary || '更新了行程').slice(0, 200),
          () => peers.get(c) === 'editor' && !done,
        )
        await send(c, { type: 'ack', id: m.id, trip: { ...safe(value), role } })
        broadcast(value)
      } catch (e) {
        send(c, { type: 'fail', id: m?.id, error: e.message }).catch(() => {})
      }
    })
  })
  const close = () => {
    if (done) return
    done = true
    p.destroy()
    peers.clear()
    members.clear()
    onRoster([])
  }
  p.on('disconnected', () => {
    if (!done) {
      close()
      onStatus(true)
    }
  })
  return {
    close,
    broadcast,
    links,
    identify(value) {
      me = cleanProfile(value)
      announce()
    },
    get count() {
      return peers.size
    },
    get id() {
      return p.id
    },
    reset(role, action) {
      links[role] = action === 'disable' ? null : secret()
      for (const [c, r] of peers)
        if (r === role) {
          peers.delete(c)
          members.delete(c)
          c.close()
        }
      announce()
    },
  }
}
export async function guestRoom(peer, secret, onUpdate, onEnd, getProfile, onRoster = () => {}) {
  const p = await openPeer()
  const conn = p.connect(peer, { reliable: true, serialization: 'binary' }),
    pending = new Map()
  let done = false,
    ready = false
  const close = () => {
    if (done) return
    done = true
    for (const [, x] of pending) x.no(Error(err))
    pending.clear()
    p.destroy()
    if (ready) onRoster([])
  }
  const identify = (value) => {
    if (ready && !done && value)
      send(conn, { type: 'profile', profile: cleanProfile(value) }).catch(() => conn.close())
  }
  try {
    const trip = await wait((ok, no) => {
      const left = () => {
        if (done) return
        close()
        if (ready) onEnd()
        else no(Error(err))
      }
      p.on('error', left)
      conn.on('close', left)
      conn.on('error', left)
      conn.on('open', () => send(conn, { type: 'join', secret }).catch(left))
      conn.on('data', (raw) => {
        try {
          const m = decode(raw)
          if (m.type === 'expired') {
            no(Error('邀请已失效，请联系发起人。'))
            return
          }
          if (m.trip) {
            validate(m.trip.data)
            if (
              !['viewer', 'editor'].includes(m.trip.role) ||
              !/^[0-9a-f-]{36}$/.test(m.trip.id) ||
              !Array.isArray(m.trip.history)
            )
              throw Error()
          }
          if (m.type === 'welcome') {
            if (!m.trip || ready || done) throw Error()
            ready = true
            ok(m.trip)
            identify(getProfile?.())
          } else if (ready && !done && m.type === 'roster') {
            if (!Array.isArray(m.people) || m.people.length > 13) throw Error()
            onRoster(
              m.people.map((person, i) => ({
                ...cleanProfile(person),
                role: i === 0 ? 'owner' : person.role === 'editor' ? 'editor' : 'viewer',
              })),
            )
          } else if (ready && m.type === 'sync') onUpdate(m.trip)
          else if (pending.has(m.id)) {
            const request = pending.get(m.id)
            m.type === 'ack' ? request.ok(m.trip) : request.no(Error(m.error || '写入失败，请重试。'))
          }
        } catch {
          left()
        }
      })
    })
    return {
      trip,
      close,
      identify,
      async save(payload) {
        const id = uid()
        try {
          return await wait((ok, no) => {
            pending.set(id, { ok, no })
            send(conn, { ...payload, id, type: 'save' }).catch(no)
          })
        } finally {
          pending.delete(id)
        }
      },
    }
  } catch (e) {
    close()
    throw e
  }
}
