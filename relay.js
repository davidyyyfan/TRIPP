// Second transport for devices without a usable WebRTC path.
// A relay request transfers one opaque packet. No raw room ID, invite or profile
// belongs in a path. The invitation is a bearer capability, not an account.
const service = 'https://ppng.io/xj2-'
const bytes = new TextEncoder()
const utf = new TextDecoder('utf-8', { fatal: true })
const hex = (buffer) => Array.from(new Uint8Array(buffer), (v) => v.toString(16).padStart(2, '0')).join('')
const random = () => crypto.getRandomValues(new Uint8Array(24))
const unexpected = '兼容通道暂时无法使用。请换网络重试，或让发起人发送行程副本。'
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
export const canRelay = () => !!(globalThis.crypto?.subtle && globalThis.AbortController && globalThis.fetch)
async function routeKey(id, token) {
  if (!canRelay()) throw Error('当前浏览器缺少加密功能，请在 Safari 或 Chrome 打开链接。')
  const seed = await crypto.subtle.importKey('raw', bytes.encode(token), 'HKDF', false, [
    'deriveKey',
    'deriveBits',
  ])
  const derive = (info) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: bytes.encode(id),
    info: bytes.encode('xingji/v2/' + info),
  })
  const key = await crypto.subtle.deriveKey(derive('payload'), seed, { name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
  const pathSeed = hex(await crypto.subtle.deriveBits(derive('path'), seed, 256))
  return async (label, stop, body, timeout = 35000) => {
    const hash = await crypto.subtle.digest('SHA-256', bytes.encode(pathSeed + '/' + label))
    const url = service + hex(hash)
    const controller = new AbortController()
    const abort = () => controller.abort()
    if (stop.aborted) throw Error(unexpected)
    stop.addEventListener('abort', abort, { once: true })
    const timer = setTimeout(abort, timeout)
    const request = {
      signal: controller.signal,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    }
    const params = (iv) => ({ name: 'AES-GCM', iv, additionalData: hash })
    try {
      if (body !== undefined) {
        const iv = crypto.getRandomValues(new Uint8Array(12))
        const cipher = await crypto.subtle.encrypt(params(iv), key, bytes.encode(body))
        const r = await fetch(url, { ...request, method: 'POST', body: new Blob([iv, cipher]) })
        const text = await r.text()
        if (label === 'join' && [400, 409].includes(r.status))
          throw Object.assign(Error(unexpected), { busy: true })
        if (!r.ok || /\[(ERROR|WARN)\]/i.test(text)) throw Error(unexpected)
        return
      }
      const r = await fetch(url, request)
      if (!r.ok) throw Error(unexpected)
      const max = label.startsWith('data/') ? 6000000 : 250
      if (Number(r.headers.get('content-length')) > max) {
        await r.body?.cancel()
        throw Error(unexpected)
      }
      let packet
      if (r.body?.getReader) {
        const stream = r.body.getReader(),
          parts = []
        let size = 0
        for (;;) {
          const { done, value } = await stream.read()
          if (done) break
          size += value.length
          if (size > max) {
            await stream.cancel()
            throw Error(unexpected)
          }
          parts.push(value)
        }
        packet = new Uint8Array(size)
        let start = 0
        for (const chunk of parts) {
          packet.set(chunk, start)
          start += chunk.length
        }
      } else packet = new Uint8Array(await r.arrayBuffer())
      if (packet.length > max || packet.length < 28) throw Error(unexpected)
      return utf.decode(await crypto.subtle.decrypt(params(packet.slice(0, 12)), key, packet.slice(12)))
    } finally {
      clearTimeout(timer)
      stop.removeEventListener('abort', abort)
    }
  }
}

// Each HTTP response is paired with one POST. Use distinct slots for each
// direction and sequence, and fresh challenges on both ends for every join.
function channel(wire, sid, owner) {
  const events = {},
    stop = new AbortController()
  let sent = 0,
    received = 0,
    queue = Promise.resolve(),
    lastIn = Date.now(),
    lastOut = lastIn
  let timer,
    queued = 0,
    closed = false
  const slot = (out, n) => 'data/' + sid + '/' + (out === owner ? 'host' : 'guest') + '/' + n
  function emit(name, value) {
    for (const handler of events[name] || []) handler(value)
  }
  function close(notify = true) {
    if (closed) return
    closed = true
    clearInterval(timer)
    stop.abort()
    if (notify) wire(slot(true, sent), new AbortController().signal, 'bye', 4000).catch(() => {})
    emit('close')
  }
  const socket = {
    relay: true,
    get open() {
      return !closed
    },
    on(name, fn) {
      ;(events[name] ??= []).push(fn)
    },
    close,
    send(data) {
      if (closed || queued >= 40) {
        close()
        return Promise.reject(Error(unexpected))
      }
      queued++
      const delivered = queue.then(async () => {
        if (closed) throw Error(unexpected)
        const seq = sent++
        await wire(slot(true, seq), stop.signal, data, 17000)
        lastOut = Date.now()
      })
      queue = delivered.catch(() => close(false)).finally(() => queued--)
      return delivered
    },
    start() {
      if (closed) return
      timer = setInterval(() => {
        if (Date.now() - lastIn > 76000) return close()
        if (!queued && Date.now() - lastOut >= 24000) socket.send('hi').catch(() => {})
      }, 5000)
      emit('open')
      ;(async () => {
        while (!closed) {
          try {
            const raw = await wire(slot(false, received), stop.signal)
            if (closed) return
            received++
            lastIn = Date.now()
            if (raw === 'bye') return close(false)
            if (raw !== 'hi') emit('data', raw)
          } catch {
            if (closed) return
            if (Date.now() - lastIn > 74000) return close(false)
            await delay(1250)
          }
        }
      })()
    },
  }
  return socket
}
const valid = (v) => /^[a-f0-9]{48}$/.test(v)
export function listenRelay(id, token, accept, report) {
  const stop = new AbortController()
  const { signal } = stop
  async function respond(wire, guest) {
    const host = hex(random())
    await wire('answer/' + guest, signal, host, 11000)
    if (signal.aborted) return
    const socket = channel(wire, guest + '/' + host, true)
    accept(socket)
    socket.start()
  }
  ;(async () => {
    const wire = await routeKey(id, token)
    let fails = 0
    while (!signal.aborted) {
      const start = Date.now()
      try {
        const guest = await wire('join', signal, undefined, 180000)
        if (signal.aborted) return
        if (!valid(guest)) throw Error()
        report(true)
        fails = 0
        respond(wire, guest).catch(() => {})
      } catch {
        if (signal.aborted) return
        if (Date.now() - start > 24000) {
          fails = 0
          continue
        }
        if (++fails >= 2) report(false)
        await delay(Math.min(fails * 1600, 15000))
      }
    }
  })().catch(() => {
    if (!signal.aborted) report(false)
  })
  return () => stop.abort()
}
export async function dialRelay(id, token, signal) {
  const wire = await routeKey(id, token)
  const guest = hex(random())
  let host
  try {
    // A shared invite has one rendezvous slot. Friends opening the same
    // link at the same time may see a busy slot until its previous POST completes.
    for (let attempt = 0; ; attempt++) {
      try {
        await wire('join', signal, guest, 10000)
        break
      } catch (e) {
        if (!e.busy || signal.aborted || attempt >= 3) throw e
        await delay(300 * (attempt + 1) + Math.random() * 650)
      }
    }
    host = await wire('answer/' + guest, signal, undefined, 9500)
    if (!valid(host)) throw Error()
  } catch {
    throw Error('兼容通道没有收到回应。请让发起人回到原行程，确认协作仍开启，并重新发送邀请。')
  }
  return channel(wire, guest + '/' + host, false)
}
