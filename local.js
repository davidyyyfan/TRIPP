import { duration, uid } from './trips.js'
export const kinds = ['items', 'bookings', 'notes', 'expenses', 'checks']
const dayOk = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s
const text = (s, max) => typeof s === 'string' && s.trim().length && s.length <= max
const id = (s) => typeof s === 'string' && /^[0-9a-f-]{36}$/.test(s)
export function validate(d) {
  const assert = (status) => {
    if (!status) throw Error('行程格式无效，请检查日期、成员、坐标和金额。')
  }
  assert(
    d &&
      text(d.title, 180) &&
      text(d.destination, 300) &&
      dayOk(d.start) &&
      dayOk(d.end) &&
      duration(d) >= 1 &&
      duration(d) <= 365,
  )
  assert(
    typeof d.cover === 'string' &&
      /^[a-z]+$/.test(d.cover) &&
      typeof d.currency === 'string' &&
      /^[A-Z]{3}$/.test(d.currency) &&
      Number.isFinite(d.budget) &&
      d.budget >= 0,
  )
  assert(
    Array.isArray(d.people) &&
      d.people.length &&
      d.people.length <= 50 &&
      d.people.every((x) => text(x, 90)) &&
      new Set(d.people).size === d.people.length,
  )
  const seen = new Set()
  for (const name of kinds) {
    assert(Array.isArray(d[name]) && d[name].length <= 4000)
    for (const e of d[name]) {
      assert(e && id(e.id) && !seen.has(e.id) && text(e.title, 300))
      seen.add(e.id)
      if (e.file) assert(['notes', 'bookings'].includes(name) && id(e.file.id) && text(e.file.name, 300))
      if (e.kind) assert(typeof e.kind === 'string' && !(e.kind in Object.prototype))
      if (e.date != null) assert(dayOk(e.date))
      if (e.until) assert(dayOk(e.until))
      if (e.time) assert(typeof e.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))
      if (e.flight)
        assert(
          ['from', 'to'].every((k) => typeof e.flight[k] === 'string' && /^[A-Z]{3}$/.test(e.flight[k])) &&
            (!e.flight.arrival || /^([01]\d|2[0-3]):[0-5]\d$/.test(e.flight.arrival)),
        )
      if (name === 'items') {
        assert(Number.isInteger(e.day) && e.day >= 0 && e.day < duration(d))
        assert(
          (e.lat == null && e.lng == null) ||
            (Number.isFinite(e.lat) && Number.isFinite(e.lng) && Math.abs(e.lat) <= 90 && Math.abs(e.lng) <= 180),
        )
        assert(!e.time || (typeof e.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(e.time)))
      }
      if (name === 'expenses') {
        assert(
          Number.isFinite(e.amount) &&
            e.amount > 0 &&
            e.amount <= 999999999 &&
            d.people.includes(e.payer) &&
            Array.isArray(e.split) &&
            e.split.length &&
            e.split.every((x) => d.people.includes(x)) &&
            new Set(e.split).size === e.split.length,
        )
        if (e.fx)
          assert(
            typeof e.fx.currency === 'string' &&
              /^[A-Z]{3}$/.test(e.fx.currency) &&
              Number.isFinite(e.fx.original) &&
              Number.isFinite(e.fx.rate) &&
              e.fx.rate > 0,
          )
      }
    }
  }
  const serial = JSON.stringify(d, (k, v) => {
    if (['constructor', '__proto__', 'prototype', 'toString', 'valueOf'].includes(k))
      throw Error('不支持的行程字段。')
    return v
  })
  if (new TextEncoder().encode(serial).length > 1600000) throw Error('单个行程内容太多，请拆分行程。')
  return d
}
const opened = () =>
  new Promise((resolve, reject) => {
    const r = indexedDB.open('roam-db-1@' + location.pathname.replace(/index\.html$/i, ''), 1)
    r.onupgradeneeded = () => {
      for (const name of ['trips', 'files']) r.result.createObjectStore(name)
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(Error('浏览器未允许使用本地数据库。请改用普通模式，并允许保存网站内容。'))
  })
let connection
async function tx(mode, action) {
  const db = await (connection ??= opened())
  return new Promise((resolve, reject) => {
    const t = db.transaction(['trips', 'files'], mode),
      trips = t.objectStore('trips'),
      files = t.objectStore('files')
    let value
    action(
      trips,
      files,
      (x) => (value = x),
      () => t.abort(),
    )
    t.oncomplete = () => resolve(value)
    t.onabort = () =>
      reject(Error(t.error ? '本机保存失败，请检查磁盘可用空间。' : '行程已由另一个窗口更新，请重新打开后再试。'))
  })
}
export const allTrips = () =>
  tx('readonly', (s, f, done) => {
    const q = s.getAll()
    q.onsuccess = () => done(q.result)
  })
export const getTrip = (id) =>
  tx('readonly', (s, f, done) => {
    const q = s.get(id)
    q.onsuccess = () => done(q.result)
  })
export const readFile = (id, fid) =>
  tx('readonly', (s, f, done) => {
    const q = f.get(id + '/' + fid)
    q.onsuccess = () => done(q.result)
  })
export const attachments = (d) => [...d.bookings, ...d.notes].map((x) => x.file).filter(Boolean)
export async function storeTrip(record, expected, additions = [], remove = false) {
  if (!remove) validate(record.data)
  return tx('readwrite', (s, f, done, abort) => {
    const q = s.get(record.id)
    q.onsuccess = () => {
      const prev = q.result
      if ((prev?.version || 0) !== expected) return abort()
      const keep = new Set(remove ? [] : attachments(record.data).map((x) => x.id))
      if (prev) for (const a of attachments(prev.data)) if (!keep.has(a.id)) f.delete(record.id + '/' + a.id)
      if (remove) s.delete(record.id)
      else {
        for (const [key, file] of additions) if (keep.has(key)) f.put(file, record.id + '/' + key)
        s.put(record, record.id)
      }
      done(record)
    }
  })
}
export const fileIsValid = (f) =>
  f &&
  f.size > 0 &&
  f.size <= 10485760 &&
  ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type)
export async function backup(t) {
  const files = {}
  for (let a of attachments(t.data)) {
    const blob = await readFile(t.id, a.id)
    if (!blob) throw Error('缺少附件，请单独备份。')
    files[a.id] = await new Promise((ok, no) => {
      const r = new FileReader()
      r.onload = () => ok(r.result)
      r.onerror = no
      r.readAsDataURL(blob)
    })
  }
  return { version: 'roam-1', data: t.data, files }
}
export function recover(src) {
  const extra = [],
    full = src.version === 'roam-1',
    d = full ? src.data : src
  for (const name of kinds)
    for (const e of d[name]) {
      e.id = uid()
      if (e.file && full) {
        const part = src.files[e.file.id]
        if (!/^data:(image\/(png|jpeg|webp|gif)|application\/pdf);base64,/.test(part))
          throw Error('附件类型异常。')
        const [meta, bytes] = part.split(',')
        const blob = new Blob([Uint8Array.from(atob(bytes), (x) => x.charCodeAt(0))], { type: meta.slice(5, -7) })
        if (!fileIsValid(blob)) throw Error('附件无效。')
        e.file.id = uid()
        extra.push([e.file.id, blob])
      } else delete e.file
    }
  return [validate(d), extra]
}
