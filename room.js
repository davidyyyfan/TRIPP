import { listenRelay, dialRelay, canRelay } from './relay.js'
import { Peer, util } from 'peerjs'
import { uid } from './trips.js'
import { validate } from './local.js'
import { cleanProfile } from './avatars.js'
const secret = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => v.toString(16).padStart(2, '0')).join('')
const config = {
  secure: true,
  debug: 0,
  config: {
    ...util.defaultConfig,
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }, ...util.defaultConfig.iceServers],
  },
}
const err = '连接超时。请确认发起人的行程仍在前台，或切换到兼容通道。'
const fault = (code, message) => Object.assign(Error(message), { code })
function peerError(e) {
  if (e?.type === 'peer-unavailable')
    return fault('away', '找不到发起人。对方可能已刷新页面或退出，请让对方在当前行程中重新发送邀请。')
  if (e?.type === 'browser-incompatible')
    return fault('browser', '当前浏览器不支持实时直连。请在 Safari 或 Chrome 中打开，或使用兼容邀请。')
  if (['socket-error', 'network', 'socket-closed', 'server-error', 'disconnected'].includes(e?.type))
    return fault('network', '连接不到协作信令服务。请换网络或使用兼容邀请。')
  return fault('direct', '未能与发起人直连。请让对方开启兼容通道并发送新邀请。')
}
const safe = (t) => {
  const r = structuredClone(t)
  for (const e of [...r.data.bookings, ...r.data.notes]) delete e.file
  delete r.links
  delete r.packOrigin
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
async function openPeer(limit = 10000, signal) {
  if (!globalThis.RTCPeerConnection || !util.supports.data) throw peerError({ type: 'browser-incompatible' })
  const p = new Peer(uid(), config)
  try {
    await wait((ok, no) => {
      p.once('open', ok)
      p.once('error', (e) => no(peerError(e)))
      const abort = () => no(fault('cancel', '已取消连接。'))
      if (signal?.aborted) abort()
      else signal?.addEventListener('abort', abort, { once: true })
    }, limit)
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
export async function hostRoom({ load, save, onStatus, profile, onRoster = () => {}, compat = false }) {
  const relay = compat && canRelay()
  let p
  try {
    p = await openPeer(relay ? 5500 : 11000)
  } catch (e) {
    if (!relay) throw e
  }
  const id = p?.id || uid(),
    stops = {},
    unreachable = new Set(),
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
  const attach = (c, via) => {
    if (done) {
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
          if (peers.size >= 12) {
            await send(c, { type: 'full' })
            setTimeout(() => c.close(), 1200)
            return
          }
          if (!role || (via && role !== via) || done || m.type !== 'join') {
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
  }
  let retry,
    attempts = 0
  p?.on('connection', (c) => attach(c))
  p?.on('open', () => {
    attempts = 0
    if (!done) onStatus()
  })
  function reconnect() {
    if (done || !p) return
    clearTimeout(retry)
    if (p.destroyed) {
      if (!relay) {
        close()
        onStatus(true)
      }
      return
    }
    if (p.disconnected) {
      try {
        p.reconnect()
      } catch {}
    }
    if (!p.open) retry = setTimeout(reconnect, Math.min(15000, 1500 * 2 ** Math.min(attempts++, 4)))
  }
  p?.on('disconnected', () => {
    if (done) return
    onStatus()
    clearTimeout(retry)
    retry = setTimeout(reconnect, 1500)
  })
  globalThis.addEventListener('online', reconnect)
  const close = () => {
    if (done) return
    done = true
    globalThis.removeEventListener('online', reconnect)
    clearTimeout(retry)
    for (const stop of Object.values(stops)) stop?.()
    for (const c of [...peers.keys()]) c.close()
    p?.destroy()
    peers.clear()
    members.clear()
    onRoster([])
  }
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
    id,
    relay,
    get mode() {
      return relay ? (p?.open ? 'auto' : 'https') : 'direct'
    },
    get health() {
      if (unreachable.size)
        return p?.open
          ? '兼容通道暂时不可用，正在重试。目前可使用直连。'
          : '网络中断，正在重试。也可以发送行程副本。'
      if (!p?.open) return relay ? '当前使用 HTTPS 兼容通道。' : '直连信令正在重连，请稍后再邀请。'
      return relay ? '直连失败时自动切换到 HTTPS 兼容通道。' : '仅使用实时直连。'
    },
    reset(role, action) {
      if (!['editor', 'viewer'].includes(role)) throw Error('未知邀请类型')
      stops[role]?.()
      unreachable.delete(role)
      links[role] = action === 'disable' ? null : secret()
      if (relay && links[role])
        stops[role] = listenRelay(
          id,
          links[role],
          (c) => attach(c, role),
          (ok) => {
            if (done) return
            const before = unreachable.size
            ok ? unreachable.delete(role) : unreachable.add(role)
            if (before !== unreachable.size) onStatus()
          },
        )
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
export async function guestRoom(
  peer,
  secret,
  onUpdate,
  onEnd,
  getProfile,
  onRoster = () => {},
  { mode = 'direct', progress = () => {}, signal } = {},
) {
  const canRetry = mode === 'auto' && canRelay()
  const attempt = async (relay) => {
    if (signal?.aborted) throw fault('cancel', '已取消连接。')
    progress(relay ? '正在通过 HTTPS 兼容通道连接…' : '正在连接发起人…')
    const p = relay ? null : await openPeer(canRetry ? 4200 : 11000, signal)
    let conn
    try {
      if (signal?.aborted) throw Error()
      conn = relay
        ? await dialRelay(peer, secret, signal || new AbortController().signal)
        : p.connect(peer, { reliable: true, serialization: 'binary' })
      if (!conn) throw Error()
    } catch (e) {
      p?.destroy()
      throw relay ? e : peerError(e)
    }
    const pending = new Map()
    let done = false,
      ready = false
    const close = () => {
      if (done) return
      done = true
      for (const [, x] of pending) x.no(Error(err))
      pending.clear()
      conn.close()
      p?.destroy()
      if (ready) onRoster([])
    }
    const identify = (value) => {
      if (ready && !done && value)
        send(conn, { type: 'profile', profile: cleanProfile(value) }).catch(() => conn.close())
    }
    try {
      const trip = await wait(
        (ok, no) => {
          const left = (error) => {
            if (done) return
            close()
            if (ready) onEnd()
            else no(error?.code ? error : peerError(error))
          }
          p?.on('error', (e) => {
            if (!ready || !conn.open) left(e)
          })
          const abort = () => left(fault('cancel', '已取消连接。'))
          if (signal?.aborted) {
            abort()
            return
          }
          signal?.addEventListener('abort', abort, { once: true })
          conn.on('close', left)
          conn.on('error', left)
          conn.on('open', () => send(conn, { type: 'join', secret }).catch(left))
          conn.on('data', (raw) => {
            try {
              const m = decode(raw)
              if (m.type === 'full') {
                no(fault('full', '房间已满，最多同时连接 12 位旅伴。'))
                return
              }
              if (m.type === 'expired') {
                no(fault('expired', '邀请已失效。请向发起人索取新的邀请链接。'))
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
              left(fault('invalid', '收到的行程数据格式不匹配。请双方刷新到同一个版本后重新邀请。'))
            }
          })
          if (relay) conn.start()
        },
        relay ? 20000 : canRetry ? 5800 : 17000,
      )
      return {
        relay,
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
  if (mode === 'https') return attempt(true)
  try {
    return await attempt(false)
  } catch (e) {
    if (!canRetry || signal?.aborted || ['expired', 'full', 'cancel', 'invalid'].includes(e.code)) throw e
    return attempt(true)
  }
}
