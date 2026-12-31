import airports from './airports.json'
const index = new Map(airports.map((x) => [x.iata, x]))
const byCode = (code) =>
  index.get(
    String(code || '')
      .toUpperCase()
      .trim(),
  )
const alias = {
  杭州萧山: 'HGH',
  上海虹桥: 'SHA',
  上海浦东: 'PVG',
  北京首都: 'PEK',
  北京大兴: 'PKX',
  广州白云: 'CAN',
  深圳宝安: 'SZX',
  成都天府: 'TFU',
  成都双流: 'CTU',
  武汉天河: 'WUH',
  重庆江北: 'CKG',
  西安咸阳: 'XIY',
  宁波栎社: 'NGB',
  南京禄口: 'NKG',
  无锡硕放: 'WUX',
  厦门高崎: 'XMN',
  昆明长水: 'KMG',
  大理凤仪: 'DLU',
  丽江三义: 'LJG',
  长沙黄花: 'CSX',
  青岛胶东: 'TAO',
  三亚凤凰: 'SYX',
  海口美兰: 'HAK',
  天津滨海: 'TSN',
  沈阳桃仙: 'SHE',
  温州龙湾: 'WNZ',
  香港: 'HKG',
  澳门: 'MFM',
  台北桃园: 'TPE',
  台北松山: 'TSA',
  东京成田: 'NRT',
  东京羽田: 'HND',
  大阪关西: 'KIX',
  大阪伊丹: 'ITM',
  首尔仁川: 'ICN',
  首尔金浦: 'GMP',
  新加坡樟宜: 'SIN',
  曼谷素万那普: 'BKK',
  曼谷廊曼: 'DMK',
  吉隆坡: 'KUL',
  迪拜: 'DXB',
  伦敦希思罗: 'LHR',
  伦敦盖特威克: 'LGW',
  巴黎戴高乐: 'CDG',
  法兰克福: 'FRA',
  阿姆斯特丹: 'AMS',
  洛杉矶: 'LAX',
  纽约肯尼迪: 'JFK',
  旧金山: 'SFO',
  西雅图: 'SEA',
  温哥华: 'YVR',
  悉尼: 'SYD',
  墨尔本: 'MEL',
}
const local = Object.fromEntries(Object.entries(alias).map(([k, v]) => [v, k]))
const search = airports.map((x) => [x, [x.iata, x.icao, x.city, x.name, local[x.iata]].join(' ').toLowerCase()])
const label = (x) => x.iata + ' · ' + (local[x.iata] || x.name)
function distance(a, b) {
  const rad = Math.PI / 180
  return Math.round(
    12742 *
      Math.asin(
        Math.min(
          1,
          Math.hypot(
            Math.sin(((a.lat - b.lat) * rad) / 2),
            Math.sqrt(Math.cos(a.lat * rad) * Math.cos(b.lat * rad)) * Math.sin(((a.lng - b.lng) * rad) / 2),
          ),
        ),
      ),
  )
}
function instant(date, time, zone) {
  if (!date || !time) return null
  const dt = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const target = Date.parse(date + 'T' + time + 'Z')
  const toClock = (ms) => {
    const x = Object.fromEntries(dt.formatToParts(ms).map((p) => [p.type, p.value]))
    return Date.UTC(+x.year, +x.month - 1, +x.day, +x.hour, +x.minute)
  }
  let guess = target
  for (let j = 0; j < 3; j++) guess += target - toClock(guess)
  if (toClock(guess) !== target || toClock(guess - 3600000) === target || toClock(guess + 3600000) === target)
    return null
  return guess
}
function describe(a, b, dep, t, arr, at) {
  const path =
    label(a) +
    ' → ' +
    label(b) +
    '\n' +
    a.tz +
    ' → ' +
    b.tz +
    ' · 直线 ' +
    distance(a, b).toLocaleString('zh-CN') +
    ' km'
  if (!t || !at || !dep || !arr) return path
  let from, to
  try {
    from = instant(dep, t, a.tz)
    to = instant(arr, at, b.tz)
  } catch {
    return path
  }
  if (from === null || to === null) return path + '\n时区切换时间，请核对航司行程单。'
  const minutes = Math.round((to - from) / 60000)
  if (minutes <= 0) return path + '\n到达早于或等于出发，请确认当地日期和时间。'
  return (
    path + '\n抵达 ' + arr + ' ' + at + ' · 历时 ' + Math.floor(minutes / 60) + ' 小时 ' + (minutes % 60) + ' 分'
  )
}
export function flightLabel(e) {
  const a = byCode(e.flight?.from),
    b = byCode(e.flight?.to)
  return a && b ? describe(a, b, e.date, e.time, e.until || e.date, e.flight.arrival) : ''
}
export function flightCalendar(e) {
  const a = byCode(e.flight?.from),
    b = byCode(e.flight?.to)
  if (!a || !b || !e.date || !e.time) return null
  try {
    const start = instant(e.date, e.time, a.tz),
      end = instant(e.until || e.date, e.flight.arrival, b.tz)
    if (start == null) return null
    const fmt = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
    return ['DTSTART:' + fmt(start), end != null && end > start ? 'DTEND:' + fmt(end) : 'DURATION:PT1H']
  } catch {
    return null
  }
}
export function flightWidget(el, e, form) {
  const f = form.elements
  el.innerHTML =
    '<div class="pair"></div><label class="field"><span>抵达当地时间（选填）</span><input data-arrival type="time"></label><small>机场库共 ' +
    airports.length +
    ' 条记录。起飞和抵达均用当地时间，跨日请填结束日期。请以机票为准。</small><p class="note"></p>'
  el.querySelector('[data-arrival]').value = e.flight?.arrival || ''
  for (const side of ['from', 'to']) {
    const field = document.createElement('div')
    field.innerHTML =
      '<label class="field"><span>' +
      (side === 'from' ? '出发机场' : '到达机场') +
      '</span><input data-air="' +
      side +
      '" autocomplete="off" placeholder="' +
      (side === 'from' ? '杭州 / HGH' : '东京 / NRT') +
      '"></label><div class="airfix"></div>'
    el.firstChild.append(field)
    const q = field.querySelector('input'),
      list = field.lastChild
    q.value = e.flight?.[side] || ''
    q.oninput = () => {
      list.replaceChildren()
      const v = q.value.trim().toLowerCase()
      if (!v || byCode(v)) return
      let n = 0
      for (const [airport, s] of search)
        if (s.includes(v)) {
          const btn = document.createElement('button')
          btn.type = 'button'
          btn.textContent = label(airport)
          btn.onclick = () => {
            q.value = airport.iata
            list.replaceChildren()
            refresh()
          }
          list.append(btn)
          if (++n === 6) break
        }
      if (!n) list.textContent = '试试三字码或英文名'
    }
  }
  const read = () => {
    const a = el.querySelector('[data-air=from]').value.trim(),
      b = el.querySelector('[data-air=to]').value.trim(),
      arrival = el.querySelector('[data-arrival]').value
    if (!a && !b && !arrival) return null
    if (!byCode(a) || !byCode(b)) throw Error('请在列表选择两座机场，或输入机场三字码。')
    return { from: byCode(a).iata, to: byCode(b).iata, arrival }
  }
  const refresh = () => {
    el.hidden = f.kind.value !== '航班'
    const out = el.lastChild
    if (el.hidden) return
    try {
      out.textContent = flightLabel({
        flight: read(),
        time: f.time.value,
        date: f.date.value,
        until: f.until.value,
      })
    } catch {
      out.textContent = ''
    }
  }
  el.read = read
  form.addEventListener('input', refresh)
  form.addEventListener('change', refresh)
  refresh()
}
