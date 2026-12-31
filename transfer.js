import { uid } from './trips.js'

const xml = (s) =>
  String(s ?? '')
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const valid = (p) =>
  Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 85 && Math.abs(p.lng) <= 180
const key = (p) => p.lat + ',' + p.lng
function pointTag(tag, p) {
  const desc = [p.time, p.address, p.note].filter(Boolean).join(' · ')
  const lon = p.lng.toFixed(8) === '180.00000000' ? '-180.00000000' : p.lng.toFixed(8)
  return (
    '<' +
    tag +
    ' lat="' +
    p.lat.toFixed(8) +
    '" lon="' +
    lon +
    '"><name>' +
    xml(p.title) +
    '</name>' +
    (desc ? '<desc>' + xml(desc) + '</desc>' : '') +
    (p.kind ? '<type>' + xml(p.kind) + '</type>' : '') +
    '</' +
    tag +
    '>'
  )
}

// An itinerary is a planned route, not a GPS recording. Export both standalone
// waypoints and one ordered route per day without inventing timestamps.
export function gpx(d) {
  const places = d.items
    .filter(valid)
    .sort((a, b) => a.day - b.day || String(a.time || '99').localeCompare(b.time || '99'))
  if (!places.length) throw Error('请先在行程中添加至少一个有地图坐标的地点。')
  const out = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="同行" xmlns="http://www.topografix.com/GPX/1/1">',
    '<metadata><name>' + xml(d.title) + '</name></metadata>',
  ]
  const days = new Map()
  for (const p of places) {
    out.push(pointTag('wpt', p))
    if (!days.has(p.day)) days.set(p.day, [])
    days.get(p.day).push(pointTag('rtept', p))
  }
  for (const [day, list] of days)
    out.push('<rte><name>' + xml(d.title) + ' · 第 ' + (Number(day) + 1) + ' 天</name>', ...list, '</rte>')
  out.push('</gpx>')
  return new Blob([out.join('\n')], { type: 'application/gpx+xml;charset=utf-8' })
}

function quote(v) {
  const s = String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
  const start = s.normalize('NFKC').replace(/^[\s\p{Cf}]+/u, '')
  return '"' + (/^[=+@-]/.test(start) ? "'" : '') + s.replaceAll('"', '""') + '"'
}
export function csv(d) {
  const rows = [
    [
      '日期',
      '费用名称',
      '付款人',
      '支付币种',
      '原币金额',
      '汇率（记账币种 / 支付币种）',
      '汇率来源',
      '汇率日期',
      '记账币种',
      '记账金额',
      '分摊人',
      '分摊金额（记账币种）',
      '备注',
    ],
  ]
  for (const e of d.expenses) {
    const f = e.fx,
      cents = Math.round(e.amount * 100),
      n = e.split.length
    // Match settle()'s remainder assignment in the same participant order.
    const shares = e.split.map(
      (name, i) => name + ' ' + ((Math.floor(cents / n) + (i < cents % n ? 1 : 0)) / 100).toFixed(2),
    )
    rows.push([
      e.date,
      e.title,
      e.payer,
      f?.currency || d.currency,
      Number(f?.original ?? e.amount).toFixed(2),
      f?.rate ?? 1,
      f ? (f.source === 'Frankfurter' ? 'Frankfurter' : '手动') : '同币种',
      f?.asOf || '',
      d.currency,
      Number(e.amount).toFixed(2),
      e.split.join('、'),
      shares.join('；'),
      e.note,
    ])
  }
  return new Blob(['\ufeff', rows.map((row) => row.map(quote).join(',')).join('\r\n'), '\r\n'], {
    type: 'text/csv;charset=utf-8',
  })
}

function textOf(el, name, max = 120) {
  for (let p = el?.firstElementChild; p; p = p.nextElementSibling)
    if (p.localName === name) return p.textContent.replace(/\s+/g, ' ').trim().slice(0, max)
  return ''
}
const number = (s) => (/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s?.trim()) ? Number(s) : NaN)
const diff = (a, b) => ((a - b + 540) % 360) - 180

// Priority subdivision retains the endpoints and strongest bends. Break ties by
// splitting near the middle so a long, straight line still gets useful waypoints.
function simplify(points, limit = 25) {
  if (points.length <= limit) return points
  const kept = [0, points.length - 1]
  while (kept.length < limit) {
    let best = -1,
      which = 0,
      slot = 0
    for (let j = 1; j < kept.length; j++) {
      const lo = kept[j - 1],
        hi = kept[j],
        a = points[lo],
        b = points[hi]
      const scale = Math.cos(((a.lat + b.lat) * Math.PI) / 360)
      const dx = diff(b.lng, a.lng) * scale,
        dy = b.lat - a.lat,
        den = dx * dx + dy * dy
      for (let i = lo + 1; i < hi; i++) {
        const p = points[i],
          x = diff(p.lng, a.lng) * scale,
          y = p.lat - a.lat
        const t = den ? Math.min(1, Math.max(0, (x * dx + y * dy) / den)) : 0
        const score = (x - t * dx) ** 2 + (y - t * dy) ** 2 + Math.min(i - lo, hi - i) * 1e-16
        if (score > best) {
          best = score
          which = i
          slot = j
        }
      }
    }
    kept.splice(slot, 0, which)
  }
  return kept.map((i) => points[i])
}

export async function importTrack(file, day) {
  if (!Number.isInteger(day) || day < 0 || day >= 365) throw Error('请先选择导入日期。')
  if (!file?.size || file.size > 8 * 1024 * 1024) throw Error('请选择不超过 8 MB 的非空 GPX 或 KML 文件。')
  const raw = await file.text()
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|\u0000/i.test(raw))
    throw Error('请选择不含外部声明的 UTF-8 GPX 或 KML 文件。')
  const doc = new DOMParser().parseFromString(raw, 'application/xml'),
    root = doc.documentElement
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || !['gpx', 'kml'].includes(root.localName))
    throw Error('未能解析文件，请使用 UTF-8 编码的 GPX 或 KML。压缩的 KMZ 需要先解压。')
  const format = root.localName.toUpperCase()
  const line = [],
    markers = []
  let invalid = 0,
    total = 0
  function push(target, lat, lng, title = '', note = '', kind = '') {
    if (++total > 100000) throw Error('轨迹超过 10 万点，请先分段后再导入。')
    const p = { lat: number(lat), lng: number(lng), title, note, kind }
    if (!valid(p)) {
      invalid++
      return
    }
    if (target === line && line.length && key(line.at(-1)) === key(p) && p.title === line.at(-1).title) return
    target.push(p)
  }
  const markNames = new WeakMap()
  for (const el of root.getElementsByTagName('*')) {
    const tag = el.localName
    if (format === 'GPX') {
      if (!['wpt', 'rtept', 'trkpt'].includes(tag)) continue
      push(
        tag === 'wpt' ? markers : line,
        el.getAttribute('lat'),
        el.getAttribute('lon'),
        textOf(el, 'name'),
        textOf(el, 'desc', 800),
        textOf(el, 'type', 20),
      )
    } else {
      if (!['coordinates', 'coord'].includes(tag)) continue
      const parent = el.parentElement?.localName
      if (!['Point', 'LineString', 'Track'].includes(parent)) continue
      let group = el.parentElement
      while (group && group.localName !== 'Placemark') group = group.parentElement
      if (group && !markNames.has(group)) markNames.set(group, textOf(group, 'name'))
      const title = markNames.get(group) || ''
      if (tag === 'coord') {
        const [lng, lat] = el.textContent.trim().split(/\s+/, 2)
        push(line, lat, lng, title)
      } else {
        for (const token of el.textContent.matchAll(/\S+/g)) {
          const [lng, lat] = token[0].split(',', 2)
          push(parent === 'Point' ? markers : line, lat, lng, title)
        }
      }
    }
  }
  // GPX exports often contain the same waypoints in both wpt and rtept.
  // Follow the line in file order; append only unmatched standalone markers.
  const seen = new Set(line.map(key)),
    extra = markers.filter((p) => !seen.has(key(p)))
  const points = line.concat(extra)
  if (!points.length) throw Error('未找到可用路线点，请检查坐标。地图支持南北纬 85° 以内的地点。')
  const chosen = simplify(points)
  const items = chosen.map((p, i) => ({
    id: uid(),
    day,
    time: '',
    lat: p.lat,
    lng: p.lng,
    address: '',
    note: p.note,
    title: p.title || '路线点 ' + (i + 1),
    kind: ['景点', '美食', '漫步', '住宿', '交通', '购物', '其他'].includes(p.kind) ? p.kind : '其他',
  }))
  const summary = [
    format,
    points.length + ' 个有效点',
    chosen.length < points.length ? '抽稀后保留 ' + chosen.length + ' 个点' : '',
    line.length && extra.length ? '独立路点排在路线末尾' : '',
    invalid ? '跳过 ' + invalid + ' 个无效坐标' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return { items, summary }
}
