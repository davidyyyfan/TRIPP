import { kinds, validate } from './local.js'

// A snapshot identifies the owner's revision, never a live session or an editing credential.
// JSON files stay readable when an older browser has no native gzip support.
const format = 'xingji-pack-1'
const limit = 1601024 // local.validate's 1.6 MB plus the envelope
const maxPayload = limit + 4096
const invalid = '协作副本不完整，请让旅伴重发，或改发 JSON 文件。'
const tooBig = '协作副本过大，请拆分行程后再试。'
const encoder = new TextEncoder()
const fields = {
  items: 'day time address lat lng kind',
  checks: 'done group who',
  expenses: 'date amount payer',
  bookings: 'kind date time until number',
  notes: 'date author authorId',
}
function pick(object, fields) {
  const result = {}
  for (const key of fields.split(' ')) {
    const value = object[key]
    if (value === undefined) continue
    if (value !== null && !['string', 'boolean', 'number'].includes(typeof value)) throw Error(invalid)
    result[key] = value
  }
  return result
}
// Copy only supported fields, in both directions. Do not copy local file references,
// invitation secrets, history, or photo data even if present in imported documents.
function snapshot(data, { id, version }) {
  if (
    typeof id !== 'string' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw Error(invalid)
  validate(data)
  const copy = pick(data, 'title destination start end cover currency budget')
  copy.people = [...data.people]
  for (const kind of kinds) {
    copy[kind] = data[kind].map((row) => {
      const out = pick(row, 'id title note ' + fields[kind])
      if (kind === 'expenses') {
        out.split = [...row.split]
        if (row.fx) out.fx = pick(row.fx, 'currency base original rate source asOf')
      }
      if (kind === 'bookings' && row.flight) out.flight = pick(row.flight, 'from to arrival')
      if (kind === 'notes' && row.authorStyle) {
        const style = pick(row.authorStyle, 'hair skin hairColor expression accessory outfit bg')
        out.authorStyle = Object.fromEntries(
          Object.entries(style).filter(([, n]) => Number.isInteger(n) && n >= 0 && n < 10),
        )
      }
      return out
    })
  }
  return { id, version, data: validate(copy) }
}

function encode(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function decode(payload) {
  if (payload.length > Math.ceil((maxPayload * 4) / 3)) throw Error(tooBig)
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) throw Error(invalid)
  try {
    const binary = atob(payload.replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    throw Error(invalid)
  }
}

async function readGzip(bytes) {
  if (typeof DecompressionStream !== 'function')
    throw Error('此浏览器无法打开压缩副本，请改用新版浏览器或让旅伴发 JSON 文件。')
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  // Stop at the byte limit before converting to a string, even for tiny compressed inputs.
  const buffer = new Uint8Array(limit)
  let offset = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return buffer.subarray(0, offset)
      if (value.byteLength > limit - offset) {
        reader.cancel().catch(() => {})
        throw Error(tooBig)
      }
      buffer.set(value, offset)
      offset += value.byteLength
    }
  } catch (e) {
    throw Error(e.message === tooBig ? tooBig : invalid)
  } finally {
    reader.releaseLock()
  }
}

// Supply the received {id, version} as origin when sending a revised local copy back.
export async function packTrip(trip, origin = trip) {
  const json = JSON.stringify({ format, ...snapshot(trip.data, origin ?? trip) })
  const bytes = encoder.encode(json)
  if (bytes.length > limit) throw Error(tooBig)
  if (typeof CompressionStream === 'function' && typeof DecompressionStream === 'function') {
    try {
      const encoded = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
      const compressed = new Uint8Array(await new Response(encoded).arrayBuffer())
      if (compressed.length < bytes.length) return { fragment: '#pack/g' + encode(compressed), json }
    } catch {
      // Some embedded browsers expose the constructor but do not implement gzip.
    }
  }
  return { fragment: '#pack/j' + encode(bytes), json }
}

export async function unpackTrip(input) {
  if (typeof input !== 'string') throw Error(invalid)
  if (input.length > Math.ceil((maxPayload * 4) / 3) + 8192) throw Error(tooBig)
  let json = input.trim()
  if (!json.startsWith('{')) {
    const marker = json.indexOf('#pack/')
    if (marker < 0) throw Error(invalid)
    const codec = json[marker + 6]
    if (codec !== 'j' && codec !== 'g') throw Error(invalid)
    let bytes = decode(json.slice(marker + 7))
    if (codec === 'g') bytes = await readGzip(bytes)
    if (bytes.length > limit) throw Error(tooBig)
    try {
      json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      throw Error(invalid)
    }
  } else if (json.length > limit || encoder.encode(json).length > limit) throw Error(tooBig)
  let packet
  try {
    packet = JSON.parse(json)
  } catch {
    throw Error(invalid)
  }
  if (packet?.format !== format) throw Error(invalid)
  return snapshot(packet.data, packet)
}

// Call only after user confirmation. The caller must still use the database version lock
// on storeTrip to guard against edits in another tab between preview and confirmation.
export function mergePortable(current, received) {
  if (!current || !received || current.id !== received.id || current.version !== received.version)
    throw Error('原行程已更新或不匹配，请将收到的行程另存为副本。')
  const { data } = snapshot(received.data, received)
  for (const k of ['bookings', 'notes']) {
    const rows = new Map(data[k].map((e) => [e.id, e]))
    for (const old of current.data[k]) {
      if (!old.file) continue
      const row = rows.get(old.id)
      if (!row) throw Error('副本删除了带本机附件的记录。为保留附件，请另存为副本。')
      row.file = structuredClone(old.file)
    }
  }
  return validate(data)
}
