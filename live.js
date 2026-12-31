const weatherCache = new Map()
const rateCache = new Map()
const forms = new WeakMap()
const isoDay = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const validCode = (value) => typeof value === 'string' && /^[A-Z]{3}$/.test(value)
const validRate = (value) => Number.isFinite(value) && value >= 1e-10 && value <= 1e9
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

async function getJSON(url, controller) {
  const timer = setTimeout(() => controller.abort(), 14500)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (!response.ok) throw Error('服务暂不可用')
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}
const wmo = {
  0: '晴',
  1: '大部晴朗',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '雾凇',
  51: '小毛毛雨',
  53: '毛毛雨',
  55: '密集毛毛雨',
  56: '冻毛毛雨',
  57: '强冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '雪粒',
  80: '小阵雨',
  81: '阵雨',
  82: '强阵雨',
  85: '小阵雪',
  86: '强阵雪',
  95: '雷暴',
  96: '雷暴伴冰雹',
  99: '雷暴伴强冰雹',
}

// Date labels come from the point's local timezone, never the device's timezone.
export function mountWeather(el, { points = [], date } = {}) {
  if (!el) return () => {}
  const places = points.filter(
    (p) => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90 && Number.isFinite(p.lng) && Math.abs(p.lng) <= 180,
  )
  el.innerHTML =
    '<div class="wx-box"><div class="wx-top"><strong>当地天气</strong><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo ↗</a></div><div class="wx-tools"><select aria-label="天气预报地点"></select><button type="button" class="btn small">刷新</button></div><div class="wx-state" aria-live="polite"></div></div>'
  const tools = el.querySelector('.wx-tools'),
    place = el.querySelector('select'),
    refresh = el.querySelector('button'),
    state = el.querySelector('.wx-state')
  if (!isoDay(date) || !places.length) {
    tools.hidden = true
    state.textContent = !isoDay(date) ? '选择单日，查看当天的天气预报。' : '为当天的地点标记坐标，即可查看天气。'
    return () => {}
  }
  places.forEach((p, i) => place.add(new Option(p.title || '地点 ' + (i + 1), i)))
  const dateLabel = date.slice(5).replace('-', '/')
  let controller,
    seq = 0
  const archive = document.createElement('button'),
    report = document.createElement('div')
  archive.type = 'button'
  archive.className = 'btn small wx-archive'
  archive.hidden = true
  report.className = 'wx-report'
  report.setAttribute('aria-live', 'polite')
  state.after(archive, report)
  function offerArchive(now) {
    // For a future trip, look up the most recent matching calendar day with data.
    const past = date < now
    let day = date
    if (!past) {
      const cutoff = new Date(Date.parse(now) - 6 * 86400000).toISOString().slice(0, 10)
      let year = +now.slice(0, 4)
      do {
        day = String(year--) + date.slice(4)
      } while (
        year >= 1940 &&
        (day > cutoff || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)
      )
    }
    if (day < '1940-01-01' || !isoDay(day)) return
    archive.hidden = false
    archive.disabled = false
    archive.textContent = '查看 ' + day + ' 历史天气'
    archive.onclick = async () => {
      const rev = ++seq
      controller?.abort()
      controller = new AbortController()
      const { lat, lng } = places[place.selectedIndex]
      archive.disabled = true
      report.textContent = '正在查询历史天气…'
      try {
        const url =
          'https://archive-api.open-meteo.com/v1/archive?latitude=' +
          lat.toFixed(2) +
          '&longitude=' +
          lng.toFixed(2) +
          '&timezone=auto&start_date=' +
          day +
          '&end_date=' +
          day +
          '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum'
        const { daily } = await getJSON(url, controller)
        if (rev !== seq) return
        const low = daily?.temperature_2m_min?.[0],
          high = daily?.temperature_2m_max?.[0],
          rain = daily?.precipitation_sum?.[0]
        if (daily?.time?.[0] !== day || !Number.isFinite(low) || !Number.isFinite(high)) throw Error()
        const cols = [
          '历史再分析 · ' + day,
          wmo[daily.weather_code?.[0]],
          Math.round(low) + ' – ' + Math.round(high) + ' °C',
        ]
        if (Number.isFinite(rain)) cols.push('降水量 ' + rain + ' mm')
        report.textContent = cols.filter(Boolean).join(' · ') + (past ? '' : '。仅作往年同期参考。')
        archive.hidden = true
      } catch {
        if (rev === seq) report.textContent = '暂时无法获取该日的历史天气，请稍后重试。'
      } finally {
        if (rev === seq) archive.disabled = false
      }
    }
  }
  function display(daily) {
    const idx = daily.time.indexOf(date)
    if (idx < 0) {
      state.textContent =
        date < daily.time[0] ? dateLabel + ' 已过预报期。' : dateLabel + ' 暂未发布预报，最多可查含今天的 16 天。'
      offerArchive(daily.time[0])
      return
    }
    const low = daily.temperature_2m_min?.[idx],
      high = daily.temperature_2m_max?.[idx],
      rain = daily.precipitation_probability_max?.[idx]
    const data = []
    if (Object.hasOwn(wmo, daily.weather_code?.[idx])) data.push(wmo[daily.weather_code[idx]])
    if (Number.isFinite(low) && Number.isFinite(high))
      data.push(Math.round(low) + ' – ' + Math.round(high) + ' °C')
    if (Number.isFinite(rain)) data.push('最高降水概率 ' + Math.round(rain) + '%')
    state.textContent = dateLabel + '  ' + (data.length ? data.join(' · ') : '该地点暂无预报')
  }
  async function load(force = false) {
    const rev = ++seq
    archive.hidden = true
    report.textContent = ''
    controller?.abort()
    controller = new AbortController()
    const { lat, lng } = places[place.selectedIndex]
    // The automatic forecast uses rounded coordinates without place names or dates.
    const key = lat.toFixed(2) + '/' + lng.toFixed(2)
    const prev = weatherCache.get(key)
    const fresh = prev && Date.now() - prev.at < 30 * 60000
    if (!force && fresh) {
      refresh.disabled = false
      display(prev.daily)
      return
    }
    state.textContent = '正在获取 ' + dateLabel + ' 的预报…'
    refresh.disabled = true
    try {
      const url =
        'https://api.open-meteo.com/v1/forecast?latitude=' +
        lat.toFixed(2) +
        '&longitude=' +
        lng.toFixed(2) +
        '&timezone=auto&forecast_days=16&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
      const { daily } = await getJSON(url, controller)
      if (rev !== seq) return
      if (!Array.isArray(daily?.time) || !daily.time.length || !daily.time.every(isoDay)) throw Error()
      if (weatherCache.size >= 128) weatherCache.delete(weatherCache.keys().next().value)
      weatherCache.set(key, { daily, at: Date.now() })
      display(daily)
    } catch {
      if (rev === seq) {
        if (fresh) {
          display(prev.daily)
          state.textContent += '（刷新失败，显示 30 分钟内缓存）'
        } else state.textContent = '暂时无法获取天气。请检查网络后刷新。'
      }
    } finally {
      if (rev === seq) refresh.disabled = false
    }
  }
  place.onchange = () => load()
  refresh.onclick = () => load(true)
  load()
  return () => {
    seq++
    controller?.abort()
    place.onchange = refresh.onclick = archive.onclick = null
  }
}

// Round the product to whole cents exactly once. The rate may use exponential notation.
function convert(original, rate) {
  const [digits, exponent = '0'] = String(rate).toLowerCase().split('e')
  const places = (digits.split('.')[1] || '').length - Number(exponent)
  const numerator =
    BigInt(Math.round(original * 100)) * BigInt(digits.replace('.', '')) * 10n ** BigInt(Math.max(0, -places))
  const denominator = 10n ** BigInt(Math.max(0, places))
  return Number((numerator + denominator / 2n) / denominator) / 100
}
function sourceText(fx) {
  return (fx.source === 'Frankfurter' ? 'Frankfurter' : '手动') + (isoDay(fx.asOf) ? ' · ' + fx.asOf : '')
}
export function fxLabel(e) {
  const f = e?.fx
  if (!f || !validCode(f.currency) || !validCode(f.base) || !validRate(f.rate) || !Number.isFinite(f.original))
    return ''
  return f.original.toFixed(2) + ' ' + f.currency + ' × ' + f.rate + ' → ' + f.base + ' · ' + sourceText(f)
}

export function mountFX(el, { base, expense = {}, currencies = [] }) {
  const options = [...new Set([base, ...currencies].filter(validCode))]
  if (!validCode(base)) throw Error('请选择记账货币。')
  el.innerHTML =
    '<div class="pair"><label class="field"><span>实际金额</span><input data-fx-amount inputmode="decimal" type="number" step="0.01" min="0.01" max="999999999999" placeholder="0.00" required></label><label class="field"><span>支付币种</span><select data-fx-currency></select></label></div><div class="fx-box" hidden><label class="field"><span></span><div class="fx-rate"><input data-fx-rate type="number" inputmode="decimal" step="any" min="0.0000000001" max="1000000000" placeholder="可手动输入"></div></label><button type="button" class="btn small">取最新汇率</button><div class="fx-info" aria-live="polite"><span></span><b></b></div></div>'
  const q = (s) => el.querySelector(s)
  const amount = q('[data-fx-amount]'),
    currency = q('[data-fx-currency]'),
    rate = q('[data-fx-rate]'),
    pane = q('.fx-box'),
    title = q('.fx-box label > span')
  const get = q('button'),
    status = q('.fx-info span'),
    summary = q('.fx-info b')
  options.forEach((c) => currency.add(new Option(c, c)))
  let source = 'manual',
    asOf = today(),
    controller,
    seq = 0
  const saved = expense?.fx
  const restore =
    saved &&
    saved.base === base &&
    saved.currency !== base &&
    options.includes(saved.currency) &&
    validRate(saved.rate) &&
    Number.isFinite(saved.original) &&
    saved.original > 0
  currency.value = restore ? saved.currency : base
  amount.value = restore ? saved.original : expense?.amount || ''
  if (restore) {
    rate.value = saved.rate
    source = saved.source === 'Frankfurter' ? 'Frankfurter' : 'manual'
    asOf = isoDay(saved.asOf) ? saved.asOf : today()
  }
  function read() {
    const original = amount.valueAsNumber,
      selected = currency.value
    if (!amount.validity.valid || !Number.isFinite(original) || original <= 0)
      throw Error('请输入有效金额，最多保留两位小数。')
    const value = rate.valueAsNumber
    if (selected !== base && !validRate(value)) throw Error('请填入有效汇率或等待汇率查询完成。')
    const total = selected === base ? original : convert(original, value)
    if (!Number.isFinite(total) || total > 999999999 || total < 0.01)
      throw Error('折算后金额须在 0.01 和 999999999 ' + base + ' 之间。')
    return {
      amount: total,
      fx: selected === base ? null : { currency: selected, base, original, rate: value, source, asOf },
    }
  }
  function preview() {
    summary.textContent = ''
    if (!amount.value || !rate.value) return
    try {
      summary.textContent = '计入 ' + read().amount.toFixed(2) + ' ' + base
    } catch (e) {
      summary.textContent = e.message
    }
  }
  function cancel() {
    seq++
    controller?.abort()
    get.disabled = false
  }
  function change() {
    cancel()
    const different = currency.value !== base
    pane.hidden = !different
    rate.disabled = !different
    rate.required = different
    title.textContent = '汇率 · 1 ' + currency.value + ' 可兑换的 ' + base
    status.textContent = rate.value ? sourceText({ source, asOf }) + ' · 保存时锁定' : ''
    preview()
  }
  async function query(force) {
    cancel()
    const rev = seq,
      selected = currency.value
    if (selected === base) return
    const pair = selected + '/' + base
    get.disabled = true
    status.textContent = '正在获取最新参考汇率…'
    controller = new AbortController()
    try {
      const cached = rateCache.get(pair)
      const result =
        !force && cached && Date.now() - cached.at < 3600000
          ? cached.result
          : await getJSON('https://api.frankfurter.dev/v2/rate/' + pair, controller)
      if (rev !== seq) return
      if (result.base !== selected || result.quote !== base || !validRate(result.rate) || !isoDay(result.date))
        throw Error()
      if (result !== cached?.result) rateCache.set(pair, { result, at: Date.now() })
      rate.value = result.rate
      source = 'Frankfurter'
      asOf = result.date
      status.textContent = sourceText({ source, asOf }) + ' · 保存时锁定'
      preview()
    } catch {
      if (rev === seq)
        status.textContent = validRate(rate.valueAsNumber)
          ? '更新失败，仍用 ' + sourceText({ source, asOf })
          : '查询失败，请按实际支付汇率手动填写。'
    } finally {
      if (rev === seq) get.disabled = false
    }
  }
  currency.onchange = () => {
    rate.value = ''
    change()
    query(false)
  }
  amount.oninput = preview
  get.onclick = () => query(true)
  rate.oninput = () => {
    cancel()
    source = 'manual'
    asOf = today()
    status.textContent = '手动汇率 · 保存时锁定'
    preview()
  }
  change()
  forms.set(el, read)
  return () => {
    cancel()
    forms.delete(el)
    currency.onchange = amount.oninput = get.onclick = rate.oninput = null
  }
}
export function readFX(el) {
  if (!forms.has(el)) throw Error('请重新打开费用表单。')
  return forms.get(el)()
}
