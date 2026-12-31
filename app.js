import { flightWidget, flightLabel, flightCalendar } from './flight.js'
import icons from './icons.js'
import { themes, plans, today, addDay, duration, uid, checklist, makeTrip, settle } from './trips.js'
import { mountMap, mountSearch } from './map.js'
const $ = (s) => document.querySelector(s),
  app = $('#app'),
  dialog = $('#dialog')
const h = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const I = (name, size = 18) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(
    icons[name] || icons.Compass
  )
    .map(([tag, a]) =>
      `<${tag} ${Object.entries(a)
        .map(([k, v]) => k + '="' + v + '"')
        .join(' ')}/ >`.replace('/ >', '/>'),
    )
    .join('')}</svg>`
const B = (action, label, icon, cls = '', attr = '') =>
  `<button type="button" class="btn ${cls}" data-a="${h(action)}" ${attr}>${icon ? I(icon) : ''}${label}</button>`
const ico = (a, title, icon) => B(a, '', icon, 'icon', `aria-label="${title}" title="${title}"`)
const input = (n, l, v = '', attrs = '', type = 'text') =>
  `<label class="field"><span>${l}</span><input name="${n}" type="${type}" value="${h(v)}" ${attrs}></label>`
const area = (n, l, v = '', attrs = '') =>
  `<label class="field"><span>${l}</span><textarea name="${n}" rows="3" maxlength="8000" ${attrs}>${h(v)}</textarea></label>`
const select = (n, l, opts, v) =>
  `<label class="field"><span>${l}</span><select name="${n}">${opts
    .map((o) => {
      const [k, s] = Array.isArray(o) ? o : [o, o]
      return `<option value="${h(k)}" ${String(k) === String(v) ? 'selected' : ''}>${h(s)}</option>`
    })
    .join('')}</select></label>`
const pair = (l, r) => `<div class="pair">${l}${r}</div>`
const img = (k) => images[Object.hasOwn(themes, k) ? k : 'hero']
const date = (s, full = false) =>
  s ? (full ? s.replaceAll('-', '.') : +s.slice(5, 7) + '月' + +s.slice(-2) + '日') : ''
const days = (d) => Array.from({ length: Math.min(365, duration(d)) }, (_, i) => addDay(d.start, i))
const stamp = (n) =>
  new Date(n).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

const tabs = {
  items: ['每日行程', 'Route'],
  bookings: ['预订', 'Ticket'],
  expenses: ['旅费', 'Wallet'],
  checks: ['清单', 'ListChecks'],
  notes: ['旅记', 'NotebookPen'],
  history: ['动态', 'History'],
}
const names = { items: '行程安排', checks: '清单项', expenses: '费用', bookings: '预订', notes: '旅记' }
const categories = {
  景点: 'Landmark',
  美食: 'Utensils',
  漫步: 'Footprints',
  住宿: 'BedDouble',
  交通: 'TrainFront',
  购物: 'ShoppingBag',
  其他: 'MapPin',
}
const currencies = ['CNY', 'USD', 'EUR', 'JPY', 'HKD', 'GBP', 'SGD', 'THB', 'KRW', 'TWD', 'AUD', 'CAD', 'CHF']
const storage = 'roam-1@' + location.pathname.replace(/index\.html$/i, '')
let drafts = [],
  current = null,
  day = 0,
  tab = 'items',
  allDays = false,
  busy = false,
  serial = 0,
  timer,
  cleanup = [],
  modalCleanup = [],
  onSubmit = null,
  dirty = false,
  loadErr = false
const data = () => current?.data,
  canEdit = () => current?.role !== 'viewer' && !disconnected
const money = (v) =>
  new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: currencies.includes(data()?.currency) ? data().currency : 'CNY',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v)
const notice = (message) => {
  clearTimeout(timer)
  $('#toast').textContent = message
  $('#toast').className = 'show'
  timer = setTimeout(() => ($('#toast').className = ''), 3700)
}
const err = (e) => {
  const m = e?.message || '操作失败，请稍后重试'
  if (dialog.open && $('#error')) {
    $('#error').textContent = m
    $('#error').scrollIntoView({ block: 'nearest' })
  } else notice(m)
}
const storageGet = (k, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(storage + k)) ?? fallback
  } catch {
    return fallback
  }
}
const lsSet = (k, v) => {
  try {
    localStorage.setItem(storage + k, JSON.stringify(v))
  } catch {
    throw Error('浏览器无法保存，请检查可用空间或开启本机存储。')
  }
}
import { cleanProfile, portrait, mountEditor, styleOnly } from './avatars.js'
function loadProfile() {
  const known = cleanProfile(storageGet('-identity', null))
  if (known.id) return known
  const id = uid(),
    n = parseInt(id.slice(-4), 16)
  const person = cleanProfile({
    id,
    name: storageGet('-nickname', '') || '我',
    look: { bg: n % 10, accessory: n % 8, hair: (n >> 4) % 8, expression: (n >> 7) % 6, outfit: (n >> 3) % 8 },
  })
  try {
    lsSet('-identity', person)
  } catch {}
  return person
}
let myProfile = loadProfile(),
  roster = []
const actor = () => myProfile.name
const publicProfile = () => ({ ...myProfile, name: actor() === '我' ? '旅伴' + myProfile.id.slice(-4) : actor() })
function applyProfile(v) {
  myProfile = v
  document.querySelectorAll('.snapMe').forEach((el) => (el.innerHTML = portrait(v.look)))
  room?.identify(publicProfile())
  client?.identify(publicProfile())
  updateRoster(roster)
}
window.addEventListener('storage', (e) => {
  if (e.key === storage + '-identity' && e.newValue) applyProfile(loadProfile())
})
function personFor(id) {
  return id === myProfile.id ? myProfile : roster.find((x) => x.id === id)
}
function authorIcon(id, look) {
  if (!id) return ''
  const style = styleOnly(look)
  return (
    '<span class="authorPic" data-author="' +
    h(id) +
    '" data-style="' +
    h(JSON.stringify(style)) +
    '">' +
    portrait(personFor(id)?.look || style) +
    '</span>'
  )
}
function groupButton() {
  if (!roster.length) return ''
  const faces = roster
    .slice(0, 5)
    .map((v) => '<span title="' + h(v.name) + '">' + portrait(v.look) + '</span>')
    .join('')
  return (
    '<button class="crewButton" data-a="crew" type="button"><span class="crewPics">' +
    faces +
    '</span><i></i>' +
    roster.length +
    ' 人在线' +
    I('ChevronRight', 15) +
    '</button>'
  )
}
function groupRows() {
  const roles = { owner: '发起人', editor: '可编辑', viewer: '只读' }
  return (
    roster
      .map(
        (v) =>
          '<div class="crewRow"><span>' +
          portrait(v.look) +
          '</span><b>' +
          h(v.name) +
          (v.id === myProfile.id ? '（我）' : '') +
          '</b><small>' +
          roles[v.role] +
          '</small></div>',
      )
      .join('') || '<p>协作已结束。</p>'
  )
}
function updateRoster(people) {
  roster = people
  document.querySelectorAll('.crewBar').forEach((el) => (el.innerHTML = groupButton()))
  if ($('#crewList')) $('#crewList').innerHTML = groupRows()
  document.querySelectorAll('.authorPic').forEach((el) => {
    el.innerHTML = portrait(personFor(el.dataset.author)?.look || JSON.parse(el.dataset.style))
  })
}
function showCrew() {
  modal(
    '同行成员',
    '<div id="crewList">' +
      groupRows() +
      '</div><p class="tip">头像与昵称由本人设置，分账名单在行程中单独管理。</p>',
    null,
    null,
    B('profile', '编辑我的头像', 'Pencil', 'primary'),
  )
}

const modal = (title, html, save, fn, extra = '', wide = false) => {
  modalCleanup.splice(0).forEach((f) => f?.())
  onSubmit = fn
  dialog.className = wide ? 'wide' : ''
  dialog.innerHTML = `<form id="edit"><div class="mhead"><h2 id="dt">${title}</h2>${ico('close', '关闭', 'X')}</div><div class="mbody">${html}<div role="alert" id="error"></div></div>${save || extra ? `<div class="mfoot">${extra}<div class="spacer"></div>${save ? B('close', '取消', null, 'plain') + '<button class="btn primary" type="submit">' + h(save) + '</button>' : ''}</div>` : ''}</form>`
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('.mbody').scrollTop = 0
}
const close = () => dialog.close()
dialog.addEventListener('close', () => {
  if (dialog.open) return
  modalCleanup.splice(0).forEach((f) => f?.())
  onSubmit = null
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !dialog.open && $('.mapPage')) {
    hideExtras()
    if (sheet === 'mini') setSheet('half')
    $('#quick .jm-query')?.blur()
  }
})
dialog.addEventListener('cancel', (e) => {
  if (busy) e.preventDefault()
})
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && !busy) close()
})
function go(hash = '') {
  if (busy && dirty) return
  if (location.hash === (hash ? '#' + hash : '')) route()
  else location.hash = hash
}
async function locked(fn) {
  if (busy) return
  busy = true
  document.body.classList.add('busy')
  try {
    await fn()
  } catch (e) {
    err(e)
  } finally {
    busy = false
    document.body.classList.remove('busy')
    flush()
  }
}
dialog.addEventListener('submit', (e) => {
  e.preventDefault()
  if (!onSubmit) return
  const fd = new FormData(e.target),
    o = Object.fromEntries(fd)
  for (const k in o) if (typeof o[k] === 'string') o[k] = o[k].trim()
  locked(() => onSubmit(o, fd))
})
import {
  allTrips,
  getTrip,
  readFile,
  storeTrip,
  fileIsValid,
  backup,
  recover,
  attachments,
  validate,
} from './local.js'
import { hostRoom, guestRoom } from './room.js'
import { mountWeather, mountFX, readFX, fxLabel } from './live.js'
import { gpx, csv, importTrack } from './transfer.js'
import credits from './credits.json'
import { images, mark, licenses } from './assets.js'
let room = null,
  client = null,
  pending = null,
  disconnected = false,
  undo = null

let notifier
try {
  notifier = new BroadcastChannel(storage)
  notifier.onmessage = () => refreshLocal()
} catch {}
import { packUI } from './packui.js'
import { canRelay } from './relay.js'
const packs = packUI({
  modal,
  h,
  I,
  saveFile,
  create,
  getTrip,
  storeTrip,
  go,
  close,
  notice,
  notifier,
  log,
  publicProfile,
})
let joining
const isLocal = () => current?.role === 'owner'
function resetRoom() {
  roster = []
  room?.close()
  client?.close()
  joining?.abort()
  joining = null
  room = null
  client = null
  pending = null
  disconnected = false
  undo = null
}
function status() {
  if ($('#roomHealth')) $('#roomHealth').textContent = room?.health || '协作已结束'
  if ($('#state')) $('#state').innerHTML = syncLabel()
  if ($('#online')) $('#online').textContent = room ? '已连接 ' + room.count + ' 位旅伴' : '协作已结束'
}
function receive(t) {
  if (t?.id !== current?.id || t.version <= current.version) return
  if (busy || dialog.open) {
    if (!pending || pending.version < t.version) pending = t
    return
  }
  current = t
  undo = null
  renderTrip()
  notice('已同步新的修改')
}
function flush() {
  if (!busy && !dialog.open && pending) {
    const t = pending
    pending = null
    receive(t)
  }
}
async function refreshLocal() {
  if (!isLocal()) return
  const id = current.id,
    record = await getTrip(id)
  if (id !== current?.id) return
  if (!record) {
    go('')
    return
  }
  if (room && record.version > current.version) room.broadcast(record)
  receive(record)
}
function log(prev, d, who, summary) {
  const now = Date.now()
  return {
    ...prev,
    data: d,
    updated: now,
    version: prev.version + 1,
    history: [
      { actor: who.name, by: who.id, style: styleOnly(who.look), summary, at: now },
      ...prev.history,
    ].slice(0, 60),
  }
}
async function hostSave(version, next, who, summary, valid) {
  const id = current?.id,
    t = await getTrip(id)
  if (!t || version !== t.version) throw Error('旅伴刚修改了行程。请复制未保存的内容，关闭窗口后重试。')
  for (const k of ['bookings', 'notes']) {
    for (const prev of t.data[k].filter((x) => x.file)) {
      const item = next[k].find((x) => x.id === prev.id)
      if (!item) throw Error('只有发起人可以删除带附件的记录。')
      item.file = prev.file
    }
  }
  if (!valid() || current?.id !== id) throw Error('协作已结束。')
  const result = await storeTrip(log(t, next, who, summary), version)
  notifier?.postMessage(id)
  receive(result)
  return result
}
async function create(d, extra = [], origin = null) {
  const t = { id: uid(), role: 'owner', data: d, version: 1, updated: Date.now(), history: [] }
  if (origin) t.packOrigin = origin
  await storeTrip(t, 0, extra)
  close()
  go('trip/' + t.id)
}
async function change(summary, mutate, clean = true, extra = []) {
  if (!canEdit()) throw Error('当前不能编辑行程。')
  const prev = current,
    rev = serial
  const next = structuredClone(prev.data)
  mutate(next)
  validate(next)
  dirty = true
  try {
    let saved
    if (isLocal()) {
      saved = await storeTrip(log(prev, next, publicProfile(), summary), prev.version, extra)
      notifier?.postMessage(prev.id)
      if (rev === serial) room?.broadcast(saved)
    } else {
      if (!client || disconnected) throw Error('连接已断开，请重新加入。')
      saved = await client.save({ data: next, actor: actor(), summary, version: prev.version })
    }
    if (rev !== serial) return
    const before = attachments(prev.data).map((x) => x.id)
    undo = before.every((id) => attachments(saved.data).some((x) => x.id === id)) ? prev.data : null
    current = saved
    if (clean) close()
    renderTrip()
  } finally {
    dirty = false
  }
}
const heart = (full = false) =>
  `<svg viewBox="0 0 24 24" width="21" height="21" fill="${full ? '#ff426d' : 'none'}" stroke="${full ? '#ff426d' : 'currentColor'}" stroke-width="2.35" stroke-linejoin="round" aria-hidden="true"><path d="M20 5a5.8 5.8 0 0 0-8 .9A5.7 5.7 0 0 0 3 13c1.8 2.8 9 8 9 8s7.2-5.2 9-8a5.8 5.8 0 0 0-1-8Z"/></svg>`
const myAvatar = () => portrait(myProfile.look)
const star = (k = 20) =>
  `<svg width="${k}" height="${k}" viewBox="0 0 32 32"><path d="M16 2l3 10 11 4-11 3-3 11-4-11-10-3 10-4z" fill="#fffc00" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/></svg>`
const stopShot = (p) => {
  const i = plans[0].daily[0].findIndex(
    (v) =>
      p.title === v[1] &&
      Number.isFinite(p.lat) &&
      Math.abs(p.lat - v[3]) < 0.001 &&
      Math.abs(p.lng - v[4]) < 0.001,
  )
  return i === -1 ? '' : images['stop' + (i + 1)]
}
const badge = (p, i = 0) =>
  stopShot(p)
    ? `<img alt="" class="thumb" src="${stopShot(p)}">`
    : `<span class="topic tone${i % 5}">${I(categories[p.kind] || 'MapPin', 23)}</span>`
const bookmarks = () => storageGet('-pins', [])
const keyOf = (p) => p.lat + ',' + p.lng + '|' + p.title
const savedPoint = (p) => bookmarks().some((x) => keyOf(p) === keyOf(x))
const circle = (cmd, label, icon, cls = '') =>
  B(cmd, '', icon, 'round ' + cls, 'aria-label="' + label + '" title="' + label + '"')
const oneTap = (cmd, title, icon, desc = '') =>
  `<button type="button" data-a="${cmd}" class="tap"><span>${I(icon, 21)}</span><div>${title}${desc ? '<small>' + desc + '</small>' : ''}</div>${I('ChevronRight', 16)}</button>`
let sheet = 'half',
  mapCtrl = null,
  focusPoint = null,
  routeMode = 'car'
function header() {
  return `<header class="simple"><a href="#"><img src="${mark}" width="38" alt="">行迹</a></header>`
}
function syncLabel() {
  if (sample()) return '灵感路线'
  if (isLocal()) return room ? '协作中 · ' + room.count : '本机已保存'
  return disconnected ? '已断开' : current.role === 'viewer' ? '只读' : client?.relay ? '兼容协作' : '协作中'
}
function stories() {
  return `<div class="storyRow">${plans.map((p, i) => `<button type="button" data-a="sample:${i}" class="story ${sample() && +current.id === i ? 'now' : ''}"><span><img src="${img(p.cover)}" alt=""></span><b>${h(p.title.split(' · ')[0])}</b></button>`).join('')}<button type="button" class="story yours" data-a="library"><span>${I('Luggage', 26)}</span><b>我的旅行</b></button></div>`
}
function profileMenu() {
  modal(
    '我的',
    `<div class="person"><div>${myAvatar()}</div><h3>${h(actor())}</h3>${B('profile', '头像 DIY', 'Pencil', 'small primary')}</div><div class="actionList">${oneTap('library', '我的旅行', 'Luggage') + oneTap('pins', '收藏地点', 'Bookmark') + oneTap('join', '加入协作', 'Users') + oneTap('import', '导入行程', 'Upload') + oneTap('help', '使用帮助', 'CircleHelp') + oneTap('credits', '数据来源与授权', 'Globe')}</div>`,
  )
}
function home(ideas = false) {
  const mine = [...drafts].sort((a, b) => b.updated - a.updated)
  current = (!ideas && mine[0]) || { role: 'sample', id: '0', data: makeTrip(plans[0]), history: [] }
  if (!sample()) {
    day = nearestDay(current.data)
  }
  renderTrip()
  if (loadErr) notice('本机数据库无法打开，请检查浏览器存储权限。')
}
function nearestDay(d) {
  try {
    const recent = sessionStorage.getItem(storage + '-last-' + current.id)
    if (recent !== null && Number.isInteger(+recent) && +recent >= 0 && +recent < duration(d)) return +recent
  } catch {}
  return today() >= d.start && today() <= d.end
    ? Math.round((Date.parse(today()) - Date.parse(d.start)) / 86400000)
    : 0
}
async function library() {
  const mine = (await allTrips()).sort((a, b) => b.updated - a.updated)
  const tiles = mine
    .map(
      (t) =>
        `<button type="button" class="libCard" data-a="trip:${t.id}"><img alt="" src="${img(t.data.cover)}"><div><h3>${h(t.data.title)}</h3><small>${date(t.data.start, true)} · ${duration(t.data)} 天 · ${t.data.items.length} 站</small></div>${I('ChevronRight', 17)}</button>`,
    )
    .join('')
  modal(
    '我的旅行',
    `<div class="libBtns">${B('new', '新建行程', 'Plus', 'primary') + B('import', '导入行程', 'Upload')}</div>${mine.length ? '<input class="filter" id="filterTrips" placeholder="搜索行程或地点">' + tiles : '<p class="libTip">还没有自己的行程。新建一个，或从下面的路线开始。</p>'}<h3 class="libHead">路线灵感</h3>${plans.map((t, i) => `<button type="button" data-a="sample:${i}" class="libCard"><img src="${img(t.cover)}" alt=""><div><h3>${h(t.title)}</h3><small>${t.daily.length} 天 · ${t.daily.flat().length} 站</small></div>${I('ChevronRight', 17)}</button>`).join('')}`,
  )
  if ($('#filterTrips'))
    $('#filterTrips').oninput = (e) => {
      const q = e.target.value.toLowerCase().trim()
      dialog.querySelectorAll('[data-a^="trip:"]').forEach((el, i) => {
        const d = mine[i].data
        el.hidden = ![d.title, d.destination, ...d.items.map((x) => x.title)].join(' ').toLowerCase().includes(q)
      })
    }
}
function pins() {
  const pins = bookmarks()
  modal(
    '收藏地点',
    pins.length
      ? pins
          .map(
            (p, i) =>
              `<button class="libCard" type="button" data-a="pin:${i}">${badge(p, i)}<div><h3>${h(p.title)}</h3><small>${h(p.address || p.lat.toFixed(4) + ', ' + p.lng.toFixed(4))}</small></div>${I('ChevronRight', 18)}</button>`,
          )
          .join('')
      : `<div class="empty">${heart(true)}<h3>想去的地方，先存起来</h3><p>打开地点，点爱心就能收藏。</p>${B('search', '去搜地点', 'Search', 'primary')}</div>`,
  )
}
function previewStop(p, id) {
  if (!p) return
  focusPoint = { p, id }
  const node = $('#pop')
  document.querySelectorAll('.waypoint').forEach((x) => x.classList.toggle('isPicked', x.dataset.key === id))
  const details = `${p.time ? '<b>' + h(p.time) + '</b> · ' : ''}${h(p.address || p.kind || (Number.isFinite(p.lat) ? p.lat.toFixed(4) + ', ' + p.lng.toFixed(4) : ''))}`
  const linked = Number.isFinite(p.lat)
  node.innerHTML = `<div class="popHead">${badge(p)}<div class="grow"><h3>${h(p.title)}</h3><small>${details}</small></div>${linked ? B('like', heart(savedPoint(p)), null, 'round fav', 'aria-label="收藏或取消收藏"') : ''}${circle('dismiss', '关闭', 'X')}</div>${noteLine(p.note)}<div class="popActions">${linked ? `<a href="https://uri.amap.com/marker?position=${p.lng},${p.lat}&amp;name=${encodeURIComponent(p.title)}&amp;coordinate=wgs84&amp;src=xingji" rel="noreferrer" target="_blank" class="btn">${I('Navigation', 17)} 高德地图</a>` : ''}${id && writable() ? B('edit:' + id, '编辑地点', 'Pencil', 'primary') : !id && writable() ? B('append', '加入第 ' + (day + 1) + ' 天', 'Plus', 'primary') : !id ? B('startAt', '以此新建行程', 'Plus', 'primary') : sample() ? B('use', '使用路线', 'CopyPlus', 'primary') : ''}</div>`
  node.hidden = false
}
function hideExtras() {
  for (const id of ['#pop', '#weather']) if ($(id)) $(id).hidden = true
  $('.mapPage')?.classList.remove('routing', 'searching')
  document.querySelectorAll('.waypoint').forEach((x) => x.classList.remove('isPicked'))
}
function showPoint(p, id) {
  if (!p) return
  hideExtras()
  if (tab !== 'items') {
    tab = 'items'
    renderTrip()
  }
  if (innerWidth <= 780) setSheet('mini')
  if (id) mapCtrl?.choose(id)
  else if (Number.isFinite(p.lat)) mapCtrl?.jump(p)
  previewStop(p, id)
}
function quickAdd() {
  if (!writable())
    return modal(
      '开始旅行',
      `<div class="actionList">${oneTap('new', '新建行程', 'Plus') + (sample() ? oneTap('use', '使用当前路线', 'CopyPlus') : '') + oneTap('import', '从备份导入', 'Upload') + oneTap('join', '加入协作', 'Users')}</div>`,
    )
  modal(
    '添加',
    `<div class="actionList">${Object.entries(names)
      .map(([k, label]) => oneTap('quick:' + k, k === 'items' ? '地点或活动' : label, tabs[k][1]))
      .join('')}</div>`,
  )
}
function setSheet(size) {
  if (size !== 'mini' && sheet === 'mini') hideExtras()
  sheet = size
  const el = $('.mapPage')
  if (!el) return
  el.dataset.sheet = size
  const g = $('.pull')
  if (g) g.setAttribute('aria-expanded', String(size === 'full'))
}
function setupPlanner() {
  const grip = $('.pull')
  const body = $('.drawerBody')
  let touchY = null
  body.addEventListener(
    'touchstart',
    (e) => {
      touchY = e.touches.length === 1 && body.scrollTop < 2 ? e.touches[0].clientY : null
    },
    { passive: true },
  )
  body.addEventListener(
    'touchend',
    (e) => {
      if (touchY == null || innerWidth > 780) return
      const y = e.changedTouches[0].clientY - touchY
      if (y > 60 && body.scrollTop < 2) setSheet(sheet === 'full' ? 'half' : 'mini')
      if (y < -55 && sheet === 'half' && tab === 'items') {
        body.scrollTop = 0
        setSheet('full')
      }
      touchY = null
    },
    { passive: true },
  )
  let y = 0
  grip.onpointerdown = (e) => {
    y = e.clientY
    grip.setPointerCapture(e.pointerId)
  }
  grip.onpointerup = (e) => {
    const dy = e.clientY - y
    if (Math.abs(dy) < 15) return
    grip.swiped = Date.now()
    setSheet(dy > 0 ? (sheet === 'full' ? 'half' : 'mini') : sheet === 'mini' ? 'half' : 'full')
  }
  grip.onclick = () => {
    if (Date.now() - (grip.swiped || 0) > 300) setSheet(sheet === 'full' ? 'half' : 'full')
  }
  for (const el of document.querySelectorAll('[data-move]')) {
    el.ondragstart = (e) => e.dataTransfer.setData('text/plain', el.dataset.move)
    el.ondragover = (e) => e.preventDefault()
    el.ondrop = (e) => {
      e.preventDefault()
      const from = e.dataTransfer.getData('text/plain')
      locked(() => reorder(from, el.dataset.move))
    }
  }
}

function reorder(from, to) {
  if (allDays || !writable()) return
  const order = sorted(),
    i = order.findIndex((x) => x.id === from),
    j = to === 'prev' ? i - 1 : to === 'next' ? i + 1 : order.findIndex((x) => x.id === to)
  if (i < 0 || j < 0 || j >= order.length || i === j) return
  order.splice(j, 0, ...order.splice(i, 1))
  return applyOrder(order)
}
function applyOrder(order) {
  const slots = sorted().map((x) => x.time)
  return change('调整了行程顺序', (d) => {
    d.items = d.items.filter((x) => x.day !== day).concat(order.map((x, i) => ({ ...x, time: slots[i] || '' })))
  })
}
function optimize() {
  const stops = sorted()
  if (allDays || stops.length < 3 || stops.some((x) => x.lat == null))
    throw Error('请在单日视图选择至少三个带坐标的地点，并补齐缺少的坐标。')
  function distance(a, b) {
    const r = Math.PI / 180,
      cos = Math.cos
    return (
      6371 *
      Math.acos(
        Math.max(
          -1,
          Math.min(
            1,
            Math.sin(a.lat * r) * Math.sin(b.lat * r) + cos(a.lat * r) * cos(b.lat * r) * cos((b.lng - a.lng) * r),
          ),
        ),
      )
    )
  }
  const len = (s) => s.slice(1).reduce((sum, x, i) => sum + distance(s[i], x), 0)
  const left = stops.slice(1),
    order = [stops[0]]
  while (left.length) {
    const p = order.at(-1)
    let j = 0
    for (let i = 1; i < left.length; i++) if (distance(p, left[i]) < distance(p, left[j])) j = i
    order.push(...left.splice(j, 1))
  }
  if (len(order) >= len(stops) - 0.01) return notice('从首站出发，没有找到更短的直线顺序。')
  return ask(
    '调整地点顺序',
    '按就近顺序，直线总长从 ' +
      len(stops).toFixed(1) +
      ' km 减至 ' +
      len(order).toFixed(1) +
      ' km。保留原时间段，重新分配地点。请核对预约时间。<br><br>' +
      order.map((x) => h(x.title)).join(' → '),
    '使用新顺序',
    () => applyOrder(order),
  )
}

async function route(manual) {
  const rev = ++serial
  cleanup.splice(0).forEach((f) => f?.())
  close()
  resetRoom()
  current = null
  tab = 'items'
  day = 0
  allDays = false
  sheet = 'half'
  const [mode, id, k, transport, ...extra] = location.hash.slice(1).split('/')
  app.innerHTML = '<div class="loader">正在打开行程…</div>'
  try {
    if (mode === 'pack') {
      const raw = location.hash
      app.innerHTML =
        header() +
        '<main class="wrap empty"><h2>旅伴发来的行程</h2><p>先预览副本，再决定是否保存到本机。</p>' +
        B('reload', '预览副本', 'RefreshCw') +
        B('home', '返回首页', 'Home', 'primary') +
        '</main>'
      await packs.receive(raw)
      return
    }
    if (
      mode === 'join' &&
      (!/^[a-f0-9-]{36}$/.test(id) ||
        !/^[a-f0-9]{48}$/.test(k) ||
        extra.length ||
        ![undefined, 'm', 'h'].includes(transport))
    )
      throw Object.assign(Error('邀请链接不完整。请复制完整链接，在「头像 → 加入协作」中粘贴。'), {
        code: 'malformed',
      })
    if (!['trip', 'sample', 'join'].includes(mode)) {
      try {
        drafts = await allTrips()
        loadErr = false
      } catch {
        loadErr = true
      }
      if (rev === serial) {
        home(mode === 'ideas')
        if (mode !== 'ideas') scrollTo(0, 0)
      }
      return
    }
    let s
    if (mode === 'sample' && /^[012]$/.test(id))
      s = { role: 'sample', id, data: makeTrip(plans[+id]), history: [] }
    if (mode === 'trip' && /^[0-9a-f-]{36}$/.test(id)) s = await getTrip(id)
    if (mode === 'join' && /^[0-9a-f-]{36}$/.test(id) && /^[a-f0-9]{48}$/.test(k)) {
      joining = new AbortController()
      const path =
        transport === 'h' || (manual === 'https' && transport === 'm')
          ? 'https'
          : transport === 'm'
            ? 'auto'
            : 'direct'
      const title = transport
        ? '将尝试建立直连或通过 ppng.io 转发加密数据。'
        : '这是直连邀请。请让发起人保持行程在前台。'
      app.innerHTML =
        header() +
        '<main class="inviteWait"><span class="inviteBadge">' +
        I('Users', 32) +
        '</span><h2 id="joinStep" aria-live="polite">正在连接旅伴…</h2><p>' +
        title +
        '加入后同行成员可以看到你的昵称和头像。</p><div>' +
        B('home', '取消', 'X', 'plain') +
        (path === 'auto' ? B('tryRelay', '使用兼容通道', 'RefreshCw', 'primary') : '') +
        '</div></main>'
      const c = await guestRoom(
        id,
        k,
        (t) => {
          if (rev === serial) receive(t)
        },
        () => {
          if (rev === serial) {
            disconnected = true
            if (current) renderTrip()
            notice('连接已断开，可以导出副本或重新加入。')
          }
        },
        publicProfile,
        (people) => {
          if (rev === serial) updateRoster(people)
        },
        {
          mode: path,
          signal: joining.signal,
          progress: (message) => {
            if (rev === serial && $('#joinStep')) $('#joinStep').textContent = message
            if (rev === serial && message.includes('HTTPS')) app.querySelector('[data-a="tryRelay"]')?.remove()
          },
        },
      )
      if (rev !== serial) {
        c.close()
        return
      }
      client = c
      s = c.trip
    }
    if (rev !== serial) return
    if (!s) throw Error('没有找到行程。个人行程保存在创建它的浏览器中，协作请使用有效的邀请码。')
    current = s
    if (!sample()) day = nearestDay(s.data)
    renderTrip()
    scrollTo(0, 0)
  } catch (e) {
    if (rev !== serial) return
    if (mode === 'join') {
      const help = /MicroMessenger|QQ\/|Weibo|DingTalk/i.test(navigator.userAgent)
        ? '点右上角「···」，选择在 Safari 或系统浏览器中打开。'
        : '请在 Safari 或 Chrome 中打开完整的邀请链接。'
      const reason = ['malformed', 'expired', 'full'].includes(e.code)
        ? ''
        : transport
          ? '请让发起人保持行程在前台。'
          : '这条邀请仅支持直连。请对方在新版行迹开启「手机兼容通道」，再发新链接。'
      app.innerHTML =
        header() +
        '<main class="inviteWait"><span class="inviteBadge">' +
        I('Users', 32) +
        '</span><h2>暂时没连上旅伴</h2><p id="joinFailure">' +
        h(e.message) +
        '</p><section>' +
        h(help) +
        ' ' +
        h(reason) +
        ' 如果双方无法同时在线，可请对方在「邀请同行」里发送行程副本。</section><div>' +
        B('reload', '重新连接', 'RefreshCw', 'primary') +
        B('join', '粘贴新邀请', 'Link2', 'plain') +
        '</div><div>' +
        B('packLoad', '接收行程副本', 'Download', 'plain small') +
        B('home', '返回首页', 'Home', 'plain small') +
        '</div></main>'
      return
    }
    app.innerHTML =
      header() +
      '<main class="wrap empty"><h2>无法打开行程</h2><p>' +
      h(e.message) +
      '</p>' +
      B('reload', '重新连接', 'RefreshCw') +
      B('home', '返回首页', 'Home', 'primary') +
      '</main>'
  }
}
window.addEventListener('hashchange', route)
window.addEventListener('focus', refreshLocal)
window.addEventListener('pagehide', resetRoom)
window.addEventListener('pageshow', (e) => {
  if (e.persisted) route()
})
window.addEventListener('beforeunload', (e) => {
  if (room || dirty) {
    e.preventDefault()
    e.returnValue = ''
  }
})
dialog.addEventListener('close', flush)

const sample = () => current?.role === 'sample'
const writable = () => canEdit() && !sample()
const addBtn = (label) => (writable() ? B('add', label || '添加' + names[tab], 'Plus', 'primary small') : '')
const empty = (icon, title, caption = '') =>
  `<div class="empty">${I(icon, 34)}<h3>${title}</h3><p>${caption}</p></div>`
const titleBar = (label, add) =>
  `<div class="titleLine"><h2>${label}</h2><div class="spacer"></div>${add || ''}</div>`
const pill = (label, icon) => `<span class="pill">${I(icon, 15)}${h(label)}</span>`
const editBtn = (e) => (writable() ? ico('edit:' + e.id, '编辑', 'Pencil') : '')
const noteLine = (v) => (v ? `<p class="note">${h(v)}</p>` : '')
const att = (e) => (e.file ? B('file:' + e.id, h(e.file.name), 'Paperclip', 'attachment small') : '')
function dock() {
  const controls = sample()
    ? [
        ['map', '地图', 'Map'],
        ['library', '行程', 'Luggage'],
        ['quickAdd', '新建', 'Plus'],
        ['pins', '收藏', 'Bookmark'],
        ['join', '同行', 'Users'],
      ]
    : [
        ['tab:items', '行程', 'Map'],
        ['tab:bookings', '预订', 'Ticket'],
        ['tab:expenses', '旅费', 'Wallet'],
        ['tab:checks', '清单', 'ListChecks'],
        ['tab:notes', '旅记', 'NotebookPen'],
      ]
  return `<nav class="snapDock" aria-label="主导航">${controls
    .map(([cmd, label, icon]) => {
      const selected = cmd === 'map' || cmd === 'tab:' + tab
      return `<button type="button" data-a="${cmd}" aria-label="${label}" class="${cmd === 'quickAdd' ? 'bolt' : selected ? 'sel' : ''}" ${selected ? 'aria-current="page"' : ''}><span>${I(icon, 23)}</span>${cmd === 'quickAdd' ? '' : '<b>' + label + '</b>'}</button>`
    })
    .join('')}</nav>`
}
function renderTrip() {
  const scrolled = $('.drawerBody')?.scrollTop || 0
  cleanup.splice(0).forEach((f) => f?.())
  mapCtrl = null
  focusPoint = null
  const d = data(),
    isDemo = sample()
  document.title = isDemo ? '行迹 · 探索旅行' : d.title + ' · 行迹'
  day = Math.max(0, Math.min(duration(d) - 1, day))
  const points = sorted().filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
  const next = isDemo
    ? B('new', '新建行程', 'Plus', 'primary miniNew')
    : isLocal()
      ? B('share', room ? '管理协作' : '邀请同行', 'UserPlus', 'primary miniNew')
      : disconnected
        ? B('reload', '重连', 'RefreshCw', 'primary')
        : B('duplicate', '保存副本', 'Copy', 'small')
  const heading = `<header class="appHead"><button class="brand" title="我的旅行" data-a="library"><img src="${mark}" width="42" alt=""><b>行迹</b></button><div class="spacer"></div>${isDemo ? circle('import', '导入行程', 'Upload', 'dim') : circle('pins', '收藏地点', 'Bookmark', 'dim')}${next}</header>`
  const details = `<div class="tripTitle planHead"><div class="grow"><h1>${h(d.title)}</h1><p>${I('MapPin', 14)}${h(d.destination)}<i></i>${isDemo ? duration(d) + ' 天 · ' + d.items.length + ' 个地点' : date(d.start) + ' – ' + date(d.end) + ' · ' + d.people.length + ' 人'}</p></div>${writable() ? circle('settings', '编辑行程', 'Pencil', 'dim') : ''}${circle('more', '更多操作', 'Ellipsis', 'dim')}</div>`
  const content = { items: itinerary, bookings, expenses, checks, notes, history: historyView }[tab]()
  const extra =
    tab === 'items'
      ? isDemo
        ? B('use', '使用这条路线', 'CopyPlus', 'primary wideButton')
        : writable()
          ? B('add', '添加地点', 'Plus', 'primary wideButton')
          : ''
      : ''
  const title = !isDemo
    ? `<div class="ownerLine">${B('library', '我的旅行', 'ChevronLeft', 'plain small')}<span id="state">${syncLabel()}</span><span class="inMobile">${next}</span>${B('tab:history', '动态', 'History', 'plain small')}</div>`
    : `<section id="ideas"><div class="storyCaption"><h2>路线灵感</h2>${star(17)}</div>${stories()}</section>`
  app.innerHTML = `<main class="mapPage ${isDemo ? 'demo' : 'editing'} ${tab === 'items' ? '' : 'subpage'}" data-sheet="${sheet}">
 <div id="route"></div>
 <div class="mapTop"><div class="placeSearch" id="quick"></div><div class="mapTopRight">${B('weather', '天气', 'Sun', 'weatherButton')}${!isDemo ? circle('quickAdd', '快捷添加', 'Plus', 'newDot') : ''}<button class="snapMe" title="我的 · 头像 DIY" aria-label="我的 · 头像 DIY" data-a="me">${myAvatar()}</button></div></div>
 <div class="mapTools">${circle('locate', '我的位置', 'Navigation', 'where')}${circle('pins', '收藏地点', 'Bookmark', 'marks')}</div>
 <div id="weather" class="bubble" hidden></div><div id="pop" class="bubble" hidden></div>
 <aside class="snapSheet"><button type="button" class="pull" aria-label="展开或收起行程" aria-expanded="${sheet === 'full'}"><span></span></button>
 <div class="miniLine"><button type="button" data-a="expand"><b>${h(d.title)}</b>${I('ChevronDown')}</button>${tab === 'items' && points.length > 1 ? B('routes', '路线', 'Route', 'small') : ''}</div>
 ${heading}
 <div class="drawerBody">${title}${details}<div class="crewBar">${groupButton()}</div><div class="drawerContent">${content}</div></div>
 ${extra ? `<div class="sheetEnd">${extra}${points.length > 1 ? B('routes', '路线', 'Route', 'black roadOpen') : ''}</div>` : ''}
 </aside>
 ${dock()}
 </main>`
  const api = {}
  mapCtrl = api
  cleanup.push(
    mountMap($('#route'), {
      points,
      onSelect: (id) =>
        showPoint(
          d.items.find((p) => p.id === id),
          id,
        ),
      onMapTap: () => {
        hideExtras()
        $('#quick .jm-query')?.blur()
      },
      onLongPress: (lat, lng) =>
        showPoint({ title: '地图标记', address: lat.toFixed(5) + ', ' + lng.toFixed(5), lat, lng, kind: '其他' }),
      api,
      snap: true,
      stylePin: (button, p, i) => {
        const thumb = stopShot(p)
        button.innerHTML = `<span class="markerPic tone${i % 5}">${thumb ? '<img alt="" src="' + thumb + '">' : I(categories[p.kind] || 'MapPin', 22)}<em>${i + 1}</em></span><strong>${h(p.title)}</strong>`
      },
      startMode: routeMode,
      onMode: (m) => {
        routeMode = m
      },
    }),
  )
  const dir = $('#route .jm-directions')
  if (dir)
    dir.insertAdjacentHTML(
      'afterbegin',
      `<div class="directionHeading"><b>路线规划</b>${circle('dismiss', '关闭路线', 'X')}</div>`,
    )
  cleanup.push(
    mountSearch($('#quick'), {
      places: [...d.items, ...bookmarks(), ...plans.flatMap((t) => makeTrip(t).items)],
      onChoose: (p) => {
        const found = d.items.find((x) => x.day === day && x.lat === p.lat && x.lng === p.lng)
        showPoint(found || p, found?.id)
      },
    }),
  )
  const search = $('#quick .jm-query')
  search.placeholder = '搜索城市、景点或地址'
  const searchBody = $('#quick .jm-search')
  searchBody.querySelector('.jm-submit').innerHTML = I('Search', 21)
  searchBody.insertAdjacentHTML('afterbegin', circle('dismiss', '收起搜索', 'X', 'shut'))
  searchBody.querySelector('.jm-provider').before(search)
  searchBody.querySelector('.jm-search-bar').after(searchBody.querySelector('.jm-provider'))
  search.onfocus = () => {
    if (!$('.mapPage').classList.contains('searching')) {
      hideExtras()
      $('.mapPage').classList.add('searching')
    }
  }
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideExtras()
      search.blur()
    }
  })
  const weather = $('#weather')
  cleanup.push(
    mountWeather(weather, { points, date: isDemo ? addDay(today(), day) : allDays ? '' : days(d)[day] }),
  )
  weather.insertAdjacentHTML('afterbegin', circle('dismiss', '关闭天气', 'X'))
  const wx = $('.wx-state'),
    button = $('.weatherButton')
  const readWx = () => {
    const temp = wx?.textContent.match(/(-?\d+) – (-?\d+) °C/)
    const name = temp ? temp[2] + '°' : '天气'
    const icon = wx.textContent.includes('雪') ? 'Snowflake' : /雨|多云|阴/.test(wx.textContent) ? 'Cloud' : 'Sun'
    button.innerHTML = I(icon, 21) + name
    button.title = wx.textContent
    button.setAttribute('aria-label', '最高气温与天气预报 ' + wx.textContent)
  }
  const wxObs = new MutationObserver(readWx)
  wxObs.observe(wx, { childList: true, subtree: true, characterData: true })
  readWx()
  cleanup.push(() => wxObs.disconnect())
  setupPlanner()
  const a = $('.dates .active'),
    box = $('.dates')
  if (a) box.scrollLeft = a.offsetLeft - box.offsetLeft - box.clientWidth / 2 + a.clientWidth / 2
  $('.drawerBody').scrollTop = scrolled
}
const sorted = () =>
  data()
    .items.filter((t) => allDays || t.day === day)
    .sort((a, b) => a.day - b.day || String(a.time || '99').localeCompare(String(b.time || '99')))
function itinerary() {
  const items = sorted(),
    d = data(),
    dates = days(d)
  const reserved = d.bookings
    .filter((e) => allDays || (e.date <= dates[day] && (e.until || e.date) >= dates[day]))
    .map((e) =>
      B(
        'tab:bookings',
        h((allDays ? date(e.date) + ' · ' : '') + (e.time || e.kind) + '  ' + e.title),
        'Ticket',
        'resLink',
      ),
    )
    .join('')
  const dateRow = `<div class="dates">${dates.map((x, i) => B('day:' + i, '第 ' + (i + 1) + ' 天' + (sample() ? '' : '<span>' + date(x) + '</span>'), null, day === i && !allDays ? 'active' : '')).join('')}${B('day:all', '全部', null, allDays ? 'active' : '')}</div>`
  let n = 0
  const list = items
    .map((p, i) => {
      const j = p.lat != null ? n++ : -1
      return `${allDays && items[i - 1]?.day !== p.day ? `<h4 class="dayLabel">第 ${p.day + 1} 天${sample() ? '' : ' · ' + date(dates[p.day])}</h4>` : ''}<article class="waypoint stop" data-key="${p.id}" ${writable() && !allDays ? 'draggable="true" data-move="' + p.id + '"' : ''}>
  <button type="button" data-a="point:${p.id}" class="station">
  <span class="routeIndex tone${(j < 0 ? i : j) % 5}">${j < 0 ? I('Clock', 13) : j + 1}</span>${badge(p, j < 0 ? i : j)}
  <div><h3>${h(p.title)}</h3><small>${h(p.time || '全天')}<i></i>${h(p.kind || '地点')}</small>${sample() && p.note ? '<p class="stopTip">' + h(p.note) + '</p>' : ''}</div>${writable() ? '' : I('ChevronRight', 17)}</button>
  ${writable() ? `<div class="moveCol">${editBtn(p)}${!allDays && items.length > 1 ? `<div>${i ? B('prev:' + p.id, '↑', null, 'nudge', 'aria-label="提前"') : ''}${i < items.length - 1 ? B('next:' + p.id, '↓', null, 'nudge', 'aria-label="推后"') : ''}</div>` : ''}</div>` : ''}
  <div class="printOnly">${h(p.address)} ${h(p.note)}</div></article>${j >= 0 && i < items.length - 1 ? `<div class="legTime" data-leg="${j}" hidden></div>` : ''}`
    })
    .join('')
  const tools = writable()
    ? `<div class="subtools">${!allDays && items.length > 2 ? B('optimize', '优化顺序', 'Route', 'plain small') : ''}${undo ? B('undo', '撤销', 'RotateCcw', 'small plain') : ''}${B('track', '导入路线', 'Upload', 'small plain')}</div>`
    : ''
  return (
    dateRow +
    tools +
    reserved +
    `<div class="timeline">${list || empty('MapPin', '今天想去哪里？', '搜地点加入行程，或长按地图选点。' + (writable() ? '<br>' + B('city', '搜索「' + h(d.destination.slice(0, 15)) + '」', 'Search', 'small') : ''))}</div>` +
    (items.length > 1 && !sample() && !writable() ? B('routes', '路线规划', 'Route', 'small') : '')
  )
}

function bookings() {
  return (
    titleBar('预订凭证', addBtn()) +
    `<div class="tiles">${data()
      .bookings.slice()
      .sort((a, b) => String(a.date).localeCompare(b.date))
      .map(
        (e) =>
          `<article class="panel"><div class="row">${pill(e.kind, 'Ticket')}<div class="spacer"></div>${editBtn(e)}</div><h3>${h(e.title)}</h3><p class="muted">${I('CalendarDays', 16)}${h(e.date)} ${h(e.time)} ${e.until ? ' 至 ' + h(e.until) : ''}</p>${e.flight ? noteLine(flightLabel(e)) : ''}${e.number ? `<p>预订号　<strong>${h(e.number)}</strong></p>` : ''}${noteLine(e.note)}${att(e)}</article>`,
      )
      .join('')}</div>` +
    (data().bookings.length ? '' : empty('Ticket', '集中放好每一张票', '保存交通、酒店和门票预订信息。'))
  )
}
function expenses() {
  const d = data(),
    { total, balance, transfers } = settle(d),
    rem = d.budget - total
  return `<div class="stats"><div><span>已花费</span><strong>${money(total)}</strong></div><div><span>总预算</span><strong>${d.budget ? money(d.budget) : '未设定'}</strong></div><div><span>${rem < 0 && d.budget ? '超出预算' : '剩余预算'}</span><strong>${d.budget ? money(Math.abs(rem)) : '—'}</strong></div></div>
 <div class="grid"><section class="panel">${titleBar('费用明细', addBtn('记一笔'))}${
   d.expenses.length
     ? d.expenses
         .slice()
         .sort((a, b) => String(b.date).localeCompare(a.date))
         .map(
           (e) =>
             `<article class="line row"><div class="grow"><h3>${h(e.title)}</h3><small>${h(e.date)} · ${h(e.payer)} 支付</small><p class="muted">分摊：${h(e.split.join('、'))}</p>${fxLabel(e) ? '<small>' + h(fxLabel(e)) + '</small>' : ''}${noteLine(e.note)}</div><b>${money(e.amount)}</b>${editBtn(e)}</article>`,
         )
         .join('')
     : empty('ReceiptText', '第一笔开销花在哪了？', '选择付款人和分摊人，同伴间的应收应付会自动算好。')
 }</section>
 <section class="panel"><h2>结算建议</h2>${transfers.map((t) => `<p class="transfer"><span>${h(t.from)} 付给 ${h(t.to)}</span><b>${money(t.amount)}</b></p>`).join('') || '<p class="tip">目前已结清</p>'}<hr><h3>个人净额</h3>${Array.from(balance, ([n, v]) => `<p class="transfer"><span>${h(n)}</span><span>${v > 0 ? '应收 ' : v < 0 ? '应付 ' : ''}${money(Math.abs(v / 100))}</span></p>`).join('')}<small>按选中的人平均分摊，按分取整。仅供核账，不会发起转账。</small></section></div>`
}
function checks() {
  const d = data(),
    list = d.checks,
    n = list.filter((x) => x.done).length
  const groups = [...new Set(list.map((x) => x.group))]
  return (
    `<div class="titleLine"><h2>行前准备</h2><span class="tip">${n} / ${list.length} 已完成</span><div class="spacer"></div>${writable() && !list.length ? B('kit', '常用清单', 'ListChecks', 'small') : ''}${addBtn('添加事项')}</div><progress max="${list.length || 1}" value="${n}"></progress>
 <div class="tiles">${groups
   .map(
     (g) =>
       `<article class="panel"><h3>${h(g || '未分组')}</h3>${list
         .filter((x) => x.group === g)
         .map(
           (x) =>
             `<div class="checkline row"><button class="tick ${x.done ? 'done' : ''}" data-a="tick:${x.id}" role="checkbox" aria-checked="${!!x.done}" ${writable() ? '' : 'disabled'}><span>${x.done ? I('Check', 14) : ''}</span>${h(x.title)}</button><div class="spacer"></div><small>${h(x.who)}</small>${editBtn(x)}</div>`,
         )
         .join('')}</article>`,
   )
   .join('')}</div>` + (list.length ? '' : empty('Backpack', '还没有清单', '可以先导入常用清单，再分配给同行人。'))
  )
}
function notes() {
  return (
    titleBar('旅行笔记', addBtn('写一篇')) +
    `<div class="tiles">${data()
      .notes.slice()
      .reverse()
      .map(
        (e) =>
          `<article class="panel journal"><div class="row">${authorIcon(e.authorId, e.authorStyle)}<small>${h(e.date)} · ${h(e.author)}</small><div class="spacer"></div>${editBtn(e)}</div><h3>${h(e.title)}</h3>${noteLine(e.note)}${att(e)}</article>`,
      )
      .join('')}</div>` +
    (data().notes.length ? '' : empty('NotebookPen', '记下旅行中的灵感', '分享值得去的店，也可以记录每天的见闻。'))
  )
}
function historyView() {
  return `<section class="panel"><h2>近期更新</h2>${current.history.map((x) => `<div class="line row logLine">${authorIcon(x.by, x.style)}<b>${h(x.actor)}</b><span class="grow">${h(x.summary)}</span><small>${stamp(x.at)}</small></div>`).join('') || '<p>暂无更新</p>'}<small>最近 60 次操作 · 昵称由参与者自行填写。</small></section>`
}
function openTrip(edit = false, seed = null) {
  const d = edit
    ? data()
    : seed || {
        title: '',
        destination: '',
        start: today(),
        end: addDay(today(), 2),
        people: [actor()],
        currency: 'CNY',
        budget: 0,
        cover: 'hero',
      }
  modal(
    edit ? '编辑行程' : '新建行程',
    `${input('destination', '目的地', d.destination, 'placeholder="城市或地区，可填多个" maxlength="120" required') + input('title', '行程名称', d.title, 'placeholder="留空将用目的地命名" maxlength="80"')}
 ${pair(input('start', '出发日期', d.start, 'required', 'date'), input('end', '返程日期', d.end, 'required', 'date'))}
 ${input('people', '同行人（用逗号分隔，用于分账）', d.people.join('，'), 'required maxlength="800" placeholder="小林，阿明"')}
 ${pair(input('budget', '总预算（选填）', d.budget || '', 'min="0" step=".01" max="999999999" placeholder="暂不设定"', 'number'), select('currency', '记账货币', currencies, d.currency))}
 <fieldset><legend>选择封面</legend><div class="covers">${Object.keys(themes)
   .map(
     (k) =>
       `<label><input type="radio" name="cover" value="${k}" ${d.cover === k ? 'checked' : ''}><img src="${img(k)}" alt="${themes[k]}"></label>`,
   )
   .join('')}</div></fieldset>
 ${edit && d.bookings.length ? '<label class="opt"><input type="checkbox" name="moveBookings">改变出发日时，同步平移已记录的预订日期</label>' : ''}${!edit && !seed ? '<label class="opt"><input type="checkbox" name="checklist" checked>加入常用行李清单</label>' : ''}
 ${!edit ? '<p class="tip">保存在当前浏览器内。之后可邀请旅伴实时协作或导出备份。</p>' : ''}`,
    edit ? '保存修改' : '创建行程',
    async (o) => {
      const people = o.people
        .split(/[,，、\n]/)
        .map((n) => n.trim())
        .filter(Boolean)
      if (!o.destination) throw Error('请填写目的地。')
      if (!o.title) o.title = o.destination.slice(0, 65) + '之旅'
      if (
        !people.length ||
        people.length > 50 ||
        people.some((n) => n.length > 60) ||
        new Set(people).size !== people.length
      )
        throw Error('请填写 1 至 50 位同行人，姓名不可重复。')
      if (!duration(o) || duration(o) < 1 || duration(o) > 365) throw Error('请检查日期，每个行程最多 365 天。')
      if (d.items?.some((x) => x.day >= duration(o))) throw Error('缩短行程前，请先移走超出返程日期的安排。')
      if (
        d.expenses?.length &&
        (o.currency !== d.currency ||
          d.expenses.some((x) => [x.payer, ...x.split].some((n) => !people.includes(n))))
      )
        throw Error('已有费用，请保留原币种和账单涉及的同行人。')
      const fields = {
        title: o.title,
        start: o.start,
        end: o.end,
        destination: o.destination,
        budget: +o.budget,
        currency: o.currency,
        cover: o.cover,
        people,
      }
      if (edit)
        return change('更新了行程信息', (t) => {
          const offset = Math.round((Date.parse(o.start) - Date.parse(t.start)) / 86400000)
          if (offset && o.moveBookings)
            for (const b of t.bookings) {
              if (b.date) b.date = addDay(b.date, offset)
              if (b.until) b.until = addDay(b.until, offset)
            }
          Object.assign(t, fields)
        })
      const doc = seed
        ? structuredClone(seed)
        : { items: [], checks: o.checklist ? checklist() : [], expenses: [], bookings: [], notes: [] }
      await create({ ...doc, ...fields })
    },
    '',
    true,
  )
  const start = dialog.querySelector('[name=start]'),
    end = dialog.querySelector('[name=end]')
  start.onchange = () => {
    if (start.value) end.value = addDay(start.value, duration(d) - 1)
  }
}

function entry(id, seed) {
  const d = data(),
    type = tab,
    e = d[type].find((v) => v.id === id) || seed || {},
    edit = !!e.id
  const title = (edit ? '编辑' : '添加') + names[type],
    name = input(
      'title',
      { items: '地点或活动', checks: '事项', notes: '标题', expenses: '费用名称', bookings: '预订名称' }[type],
      e.title,
      'required maxlength="120"',
    )
  const when = input('date', '日期', e.date || addDay(d.start, day), 'required', 'date')
  const time = input('time', '时间（选填）', e.time, '', 'time')
  const note = area('note', type === 'notes' ? '正文' : '备注（选填）', e.note, type === 'notes' ? 'required' : '')
  const file = `${e.file ? '<label class="opt"><input name="remove" type="checkbox">移除原附件 ' + h(e.file.name) + '</label>' : ''}${!isLocal() ? '<small>附件仅由发起人保存在其本机。</small>' : input('upload', '图片或 PDF（选填，限 10 MB）', '', 'accept="image/jpeg,image/png,image/gif,image/webp,application/pdf"', 'file')}`
  let box = ''
  if (type === 'items')
    box =
      pair(
        select(
          'day',
          '日期',
          days(d).map((x, i) => [i, '第 ' + (i + 1) + ' 天 · ' + date(x)]),
          e.day ?? day,
        ),
        time,
      ) +
      `<div id="place"></div>` +
      pair(name, select('kind', '分类', Object.keys(categories), e.kind)) +
      input('address', '地址（选填）', e.address, 'maxlength="300"') +
      `<details id="location"><summary>地图选点或输入坐标</summary><div id="pick"></div>${pair(input('lat', '纬度', e.lat, 'step="any" min="-85" max="85"', 'number'), input('lng', '经度', e.lng, 'step="any" min="-180" max="180"', 'number'))}</details><small id="position">${e.lat != null ? '已标记地图位置' : ''}</small>` +
      note
  if (type === 'checks')
    box =
      name +
      pair(
        input('group', '分组', e.group || '其他', 'maxlength="25"'),
        select('who', '负责人', ['', ...d.people], e.who),
      )
  if (type === 'bookings')
    box =
      name +
      pair(
        select(
          'kind',
          '类型',
          [
            '酒店',
            '民宿',
            '露营',
            '航班',
            '火车',
            '长途车',
            '地铁',
            '轮渡',
            '邮轮',
            '租车',
            '接送',
            '门票',
            '展演',
            '导览',
            '餐厅',
            '签证',
            '保险',
            '其他',
          ],
          e.kind,
        ),
        when,
      ) +
      pair(time, input('until', '结束日期（选填）', e.until, '', 'date')) +
      '<div id="flight" hidden></div>' +
      input('number', '预订号（选填）', e.number, 'maxlength="160"') +
      note +
      file
  if (type === 'expenses')
    box =
      name +
      '<div id="fx"></div>' +
      when +
      select('payer', '付款人', d.people, e.payer) +
      `<fieldset><legend>参与分摊</legend><div class="choices">${d.people.map((n) => `<label class="opt"><input type="checkbox" name="split" value="${h(n)}" ${!edit || e.split.includes(n) ? 'checked' : ''}>${h(n)}</label>`).join('')}</div></fieldset>` +
      note
  if (type === 'notes') box = name + when + note + file
  modal(
    title,
    box,
    '保存',
    async (o, fd) => {
      if (!o.title) throw Error('请输入名称。')
      const item = { ...o, id: e.id || uid() }
      if (type === 'items') {
        item.day = +o.day
        if ((o.lat === '') !== (o.lng === '')) throw Error('请同时填写纬度和经度，或同时留空。')
        item.lat = o.lat === '' ? null : +o.lat
        item.lng = o.lng === '' ? null : +o.lng
      }
      if (type === 'checks') item.done = !!e.done
      if (type === 'notes') {
        item.author = e.author || publicProfile().name
        if (!e.author || e.authorId) {
          item.authorId = e.authorId || myProfile.id
          item.authorStyle = styleOnly(e.authorStyle || myProfile.look)
        }
      }
      if (type === 'expenses') {
        item.split = fd.getAll('split')
        if (!item.split.length) throw Error('请至少选择一位分摊人。')
        Object.assign(item, readFX($('#fx')))
      }
      if (type === 'bookings' && o.kind === '航班') item.flight = $('#flight').read()
      if (type === 'bookings' && o.kind !== '航班' && o.until && o.until < o.date)
        throw Error('结束日期应在开始日期之后。')
      delete item.upload
      delete item.remove
      const extra = []
      if (e.file && !o.remove) item.file = e.file
      if (o.upload?.size > 0) {
        if (!fileIsValid(o.upload)) throw Error('请使用 10 MB 以内的图片或 PDF。')
        item.file = { id: uid(), name: o.upload.name, size: o.upload.size }
        extra.push([item.file.id, o.upload])
      }
      await change(
        (edit ? '修改了' : '添加了') + names[type] + '「' + item.title + '」',
        (obj) => {
          if (edit) obj[type][obj[type].findIndex((x) => x.id === id)] = item
          else obj[type].push(item)
          if (type === 'items' && !allDays) day = item.day
        },
        true,
        extra,
      )
    },
    edit ? B('remove:' + id, '删除', 'Trash2', 'danger plain') : '',
    type === 'items',
  )
  if (type === 'bookings') flightWidget($('#flight'), e, $('#edit'))
  if (type === 'expenses') modalCleanup.push(mountFX($('#fx'), { base: d.currency, expense: e, currencies }))
  if (type === 'items') {
    const f = $('#edit').elements,
      setPin = (a, b) => {
        f.lat.value = a.toFixed(6)
        f.lng.value = b.toFixed(6)
        $('#position').textContent = '已标记位置 · ' + a.toFixed(4) + ', ' + b.toFixed(4)
      }
    modalCleanup.push(
      mountSearch($('#place'), {
        places: [...d.items, ...plans.flatMap((t) => makeTrip(t).items)],
        onChoose: (p) => {
          f.namedItem('title').value = p.title
          f.address.value = p.address
          setPin(p.lat, p.lng)
        },
      }),
    )
    let clearPin
    $('#location').ontoggle = () => {
      clearPin?.()
      if ($('#location').open) {
        const pts =
          f.lat.value && f.lng.value
            ? [{ id: 'pick', title: f.namedItem('title').value || '地点', lat: +f.lat.value, lng: +f.lng.value }]
            : d.items.filter((x) => typeof x.lat === 'number')
        clearPin = mountMap($('#pick'), { points: pts, height: 245, onPick: setPin })
      }
    }
    modalCleanup.push(() => clearPin?.())
  }
}
function ask(title, body, ok, fn) {
  modal(title, '<p>' + body + '</p>', ok, fn)
}
function share() {
  const packActions =
    '<div class="packActions">' +
    B('packShare', '发送行程副本', 'Copy', 'plain small') +
    B('packLoad', '接收副本', 'Download', 'plain small') +
    '</div>'
  if (!isLocal()) return
  if (!room)
    return modal(
      '邀请同行',
      '<div class="inviteIntro"><b>实时协作</b><p>邀请旅伴一起改行程。你需要保持此页面在前台，离开或刷新行程后需要重新邀请。</p></div>' +
        (canRelay()
          ? '<section class="compatBox"><label><input type="checkbox" name="compat" checked>手机兼容通道</label><p>直连失败时，自动通过 ppng.io 转发加密数据。适合使用不同网络的旅伴。</p></section>'
          : '<p>此浏览器仅能尝试直连，建议使用新版 Safari 或 Chrome。</p>') +
        '<small>成员能看到昵称、头像、行程、预订号和账本。附件留在本机。直连时双方可能获知对方网络地址，请只发给可信旅伴。</small><div class="packIntro"><b>无法同时在线？</b><p>发一份能独立打开和修改的行程，旅伴改好后可发回。</p>' +
        packActions +
        '</div>',
      '开启协作',
      async (o) => {
        const rev = serial
        $('#error').textContent = '正在连接协作服务…'
        const r = await hostRoom({
          compat: o.compat === 'on',
          load: () => getTrip(current.id),
          save: hostSave,
          profile: publicProfile(),
          onRoster: (people) => {
            if (rev === serial) updateRoster(people)
          },
          onStatus: (end) => {
            if (rev !== serial) return
            if (end) {
              room = null
              close()
              notice('网络断开，协作已结束。')
            }
            status()
          },
        })
        if (rev !== serial) {
          r.close()
          return
        }
        room = r
        room.reset('editor', 'enable')
        status()
        share()
      },
    )
  const tools = [
    ['editor', '编辑邀请', '共同安排行程、编辑旅记、记账和勾选清单。'],
    ['viewer', '只读邀请', '可以查看及导出文字和坐标，不能修改。'],
  ]
  modal(
    '邀请同行',
    `<div class="row"><b id="online">已连接 ${room.count} 位旅伴</b><div class="spacer"></div>${B('end', '结束协作', 'LogOut', 'danger plain small')}</div><p>${location.protocol === 'file:' ? '把相同的 HTML 文件和邀请码发给旅伴。旅伴打开自己的文件后，点「加入协作」并粘贴邀请码。' : '旅伴在浏览器打开邀请链接即可加入。'} 请让此页面保持在前台，刷新后需重新邀请。</p><small id="roomHealth">${h(room.health)}</small><div class="crewBar">${groupButton()}</div>` +
      tools
        .map(([role, title, sub]) => {
          const t = room.links[role],
            fragment = '#join/' + room.id + '/' + t + (room.mode === 'https' ? '/h' : room.relay ? '/m' : ''),
            url =
              (location.protocol === 'file:'
                ? ''
                : location.origin + location.pathname + (location.protocol === 'https:' ? '?xj=2' : '')) + fragment
          return `<section class="shareBox"><div class="row"><h3>${role === 'editor' ? I('Pencil') : I('Eye')} ${title}</h3><div class="spacer"></div>${B('grant:' + role + ':' + (t ? 'disable' : 'enable'), t ? '关闭' : '生成邀请', t ? 'Link2Off' : 'Link2', t ? 'small plain danger' : 'small primary')}</div><p class="tip">${sub}</p>${t ? `<div class="row"><input id="url-${role}" aria-label="${title}" readonly value="${h(url)}">${B('copy:' + role, '复制', 'Copy', 'small') + ico('grant:' + role + ':rotate', '重置链接', 'RefreshCw')}</div>` : ''}</section>`
        })
        .join('') +
      packActions,
  )
}
function more() {
  modal(
    '行程工具',
    `<div class="stack">${(isLocal() ? B('backup', '完整备份（含本机附件）', 'Files') : '') + B('export', '导出行程数据（JSON）', 'Download') + B('ics', '导出日历（ICS）', 'CalendarDays') + B('gpx', '导出路线（GPX）', 'Route') + (writable() ? B('track', '导入路线（GPX / KML）', 'Upload') : '') + B('csv', '导出账本（CSV）', 'Wallet') + B('print', '打印行程 / 保存 PDF', 'Printer') + B('duplicate', '另存为本机行程', 'Copy') + (isLocal() ? B('delete', '删除行程', 'Trash2', 'danger') : '')}</div><small>完整备份可以在首页导入。普通导出和复制不含附件。</small>`,
  )
}
function loadTrack() {
  modal(
    '导入路线',
    input('upload', '选择 GPX 或 KML 文件', '', 'accept=".gpx,.kml" required', 'file') +
      select(
        'day',
        '添加到哪一天',
        days(data()).map((x, i) => [i, '第 ' + (i + 1) + ' 天 · ' + date(x)]),
        day,
      ),
    '预览',
    async (o) => {
      const { items, summary } = await importTrack(o.upload, +o.day)
      modal(
        '确认路线',
        '<p>' + h(summary) + '</p><ol>' + items.map((x) => '<li>' + h(x.title) + '</li>').join('') + '</ol>',
        '添加到行程',
        () =>
          change('导入了路线', (d) => {
            d.items.push(...items)
            day = +o.day
            allDays = false
            tab = 'items'
          }),
      )
    },
  )
}
function dataCopy() {
  const d = structuredClone(data())
  for (const k in names) for (const e of d[k]) delete e.file
  return d
}
function saveFile(name, blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name.replace(/[\\\/:*?"<>|]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
function ics() {
  const d = data(),
    escape = (s) =>
      String(s || '')
        .replace(/\\/g, '\\\\')
        .replace(/\r?\n/g, '\\n')
        .replace(/([,;])/g, '\\$1')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Xingji//Trips//ZH']
  for (const e of [
    ...d.items,
    ...d.bookings.filter((e) => e.date).map((e) => ({ ...e, booking: true, address: e.kind })),
  ]) {
    const dt = e.booking ? e.date : addDay(d.start, e.day),
      base = dt.replaceAll('-', '')
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + e.id + '@xingji',
      'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    )
    const flight = e.booking && flightCalendar(e)
    if (flight) lines.push(...flight)
    else if (/^\d\d:\d\d$/.test(e.time))
      lines.push(
        'DTSTART:' + base + 'T' + e.time.replace(':', '') + '00',
        e.until && e.until > dt
          ? 'DTEND:' + e.until.replaceAll('-', '') + 'T' + e.time.replace(':', '') + '00'
          : 'DURATION:PT1H',
      )
    else
      lines.push(
        'DTSTART;VALUE=DATE:' + base,
        'DTEND;VALUE=DATE:' + (e.until && e.until > dt ? e.until : addDay(dt, 1)).replaceAll('-', ''),
      )
    lines.push(
      'SUMMARY:' + escape(e.title),
      'LOCATION:' + escape(e.address),
      'DESCRIPTION:' + escape(e.note),
      'END:VEVENT',
    )
  }
  if (!d.items.length && !d.bookings.length) throw Error('还没有可以导出的安排或预订。')
  saveFile(
    d.title + '.ics',
    new Blob([[...lines, 'END:VCALENDAR', ''].join('\r\n')], { type: 'text/calendar;charset=utf-8' }),
  )
  close()
}
function doImport() {
  modal(
    '导入行程',
    input('upload', '选择行迹导出的 JSON 或完整备份', '', 'accept=".json,application/json" required', 'file') +
      '<p class="tip">将创建独立副本，不会覆盖原行程。GPX 和 KML 请在行程内导入。</p>',
    '导入',
    async (o) => {
      if (!o.upload || o.upload.size > 160 * 1024 * 1024) throw Error('请选择 160 MB 以内的 JSON 文件。')
      let result
      const raw = await o.upload.text()
      let src
      try {
        src = JSON.parse(raw)
      } catch {
        throw Error('文件格式有误，请选择有效的行迹 JSON。')
      }
      if (src?.format === 'xingji-pack-1') return packs.receive(raw)
      try {
        result = recover(src)
      } catch {
        throw Error('文件格式有误，请选择有效的行迹 JSON。')
      }
      await create(...result)
    },
  )
}
const help = () =>
  modal(
    '使用帮助',
    `<h3>用地图安排一天</h3><p>点击地图上的照片查看地点，爱心可收藏。搜索地名，或长按地图选择任意位置。进入自己的行程后，选好日期就能将地点加入当天。点「路线」后选交通方式并计算，可查看每段的时间与距离。天气按钮显示这一天的最高气温，灵感路线从今天起算。</p><p>手机上点击或拖动白色卡片顶部的短横线，可以展开和收起行程。点右上角头像可找到收藏、协作及导入入口。选择「头像 DIY」可以换装、上传照片和修改昵称。协作中点在线头像可以查看同行成员。</p><h3>行程保存在这台设备</h3><p>选择新建或使用模板，添加地点后可以直接搜索地名，也能手填坐标。点行程右侧的「更多」导出完整备份。在另一台设备上点击头像，选择「导入行程」即可恢复。清除浏览器数据、更换浏览器、移动本地 HTML 都可能导致原数据不可见。</p><h3>一起规划</h3><p>创建行程后点「邀请同行」。打开网页版链接即可加入。从本机 HTML 发起时，旅伴应打开同一版本的文件，点击头像进入「加入协作」粘贴邀请码。勾选手机兼容通道后，直连不通时会通过 ppng.io 转发加密数据。发起人要保持行程在前台，退出或刷新后须重新邀请。双方不能同时在线时，可以用「发送行程副本」，改好再发回。行程内全部文字和坐标对参与者可见，附件仅保存在发起人本机。</p><h3>地图与实时资料</h3><p>地图随位置加载。在线检索会发送关键词，计算路线会发送站点坐标。天气按有坐标的首站获取，外币按可用的最新参考汇率计算，可以手动修改。地图、天气和汇率需要联网，公共服务可能限流，路线不含实时路况。</p><h3>预订和支付</h3><p>记录已购订单、收据和费用。订票、酒店付款或真实转账需在相应服务中完成。</p>` +
      B('credits', '查看数据来源', 'Globe', 'small'),
  )
function profile() {
  let editor
  modal(
    '我的头像',
    '<div id="avEditor"></div>' +
      input('nickname', '昵称', actor(), 'required maxlength="26" autocomplete="nickname"') +
      '<small class="avTip">保存在这个浏览器。协作时大家能看到昵称和头像，照片只共享裁切后的缩略图。</small>',
    '保存',
    (o) => {
      if (!o.nickname) throw Error('请填写昵称')
      const next = cleanProfile({ ...myProfile, name: o.nickname, look: editor.value() })
      lsSet('-identity', next)
      applyProfile(next)
      close()
      notice('头像和昵称已保存')
    },
  )
  dialog.classList.add('artDialog')
  editor = mountEditor($('#avEditor'), myProfile.look, I)
  modalCleanup.push(() => editor.close())
}
function attribution() {
  return modal(
    '数据与授权',
    `<p>地图与路线使用 <a class="link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap 贡献者</a>、OpenFreeMap、OpenMapTiles 和 OSRM。在线搜索使用 Wikipedia、Open-Meteo 及 Photon。</p><p>天气来自 <a class="link" target="_blank" rel="noreferrer" href="https://open-meteo.com/">Open-Meteo</a>，汇率来自 <a class="link" target="_blank" rel="noreferrer" href="https://frankfurter.dev/">Frankfurter</a>。本应用使用公用服务，适合个人非商业用途。</p><p>机场信息取自 TREK 随附的 <a class="link" href="https://ourairports.com/data/" rel="noreferrer" target="_blank">OurAirports 公有领域数据</a>。不含实时航班动态。</p><p>京都首屏数据节选自 OpenFreeMap，简化图层并减少标签。© OpenMapTiles，© OpenStreetMap 贡献者，按 <a class="link" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL 1.0</a> 发布。</p><h3>图片与许可</h3><p>京都站点使用 Wikimedia Commons 缩略图，界面按比例裁切展示，照片保留原许可。</p>` +
      credits
        .map(
          (r) =>
            `<p>${h(r.caption)} · <a class="link" href="${h(r.page)}" target="_blank" rel="noreferrer">${h(r.author)}</a> · <a href="${h(r.licenseUrl)}" class="link" target="_blank" rel="noreferrer">${h(r.license)}</a></p>`,
        )
        .join('') +
      '<p><a href="https://unsplash.com/license" target="_blank" rel="noreferrer">Unsplash License</a></p><details><summary>开源组件许可</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">' +
      h(licenses) +
      '</pre></details>',
  )
}

async function action(a, p, q) {
  const d = data()
  if (a === 'close') return close()
  if (a === 'library') return library()
  if (a === 'me') return profileMenu()
  if (a === 'pins') return pins()
  if (a === 'pin') {
    close()
    const spot = bookmarks()[+p]
    const prev = d.items.find((x) => x.day === day && x.lat === spot.lat && x.lng === spot.lng)
    return showPoint(prev || spot, prev?.id)
  }
  if (a === 'quickAdd') return quickAdd()
  if (a === 'quick') {
    tab = p
    setSheet('full')
    renderTrip()
    return entry()
  }
  if (a === 'point') {
    const x = d.items.find((t) => t.id === p)
    if (x) showPoint(x, p)
    return
  }
  if (a === 'dismiss') {
    hideExtras()
    if (sheet === 'mini') setSheet('half')
    if ($('#quick .jm-query')) $('#quick .jm-query').blur()
    if (focusPoint && !focusPoint.id) mapCtrl?.fit()
    focusPoint = null
    return
  }
  if (a === 'search') {
    close()
    $('#quick .jm-query')?.focus()
    return
  }
  if (a === 'city') {
    hideExtras()
    const input = $('#quick .jm-query')
    input.focus()
    input.value = d.destination
    input.dispatchEvent(new Event('input'))
    $('#quick .jm-submit').click()
    return
  }
  if (a === 'expand') {
    setSheet('half')
    return
  }
  if (a === 'map') {
    hideExtras()
    mapCtrl?.fit()
    setSheet(sheet === 'half' ? 'mini' : 'half')
    return
  }
  if (a === 'weather') {
    const hidden = $('#weather').hidden
    hideExtras()
    if (hidden) {
      $('#weather').hidden = false
      if (innerWidth <= 780) setSheet('mini')
    }
    return
  }
  if (a === 'routes') {
    const show = !$('.mapPage').classList.contains('routing')
    hideExtras()
    if (show) {
      if (innerWidth <= 780) setSheet('mini')
      $('.mapPage').classList.add('routing')
    }
    return
  }
  if (a === 'locate') {
    if (!navigator.geolocation) return notice('当前浏览器无法定位，请使用地点搜索。')
    notice('正在请求当前位置…')
    const rev = serial
    navigator.geolocation.getCurrentPosition(
      (x) => {
        if (rev !== serial) return
        showPoint({ title: '我的位置', kind: '其他', lat: x.coords.latitude, lng: x.coords.longitude })
      },
      () => {
        if (rev === serial) notice('定位失败。可授权浏览器定位，或直接搜索城市。')
      },
      { timeout: 10000, maximumAge: 60000 },
    )
    return
  }
  if (a === 'like' && focusPoint) {
    const { p: spot, id } = focusPoint,
      remove = savedPoint(spot)
    const next = bookmarks().filter((x) => keyOf(x) !== keyOf(spot))
    if (!remove)
      next.unshift({
        title: spot.title,
        lat: spot.lat,
        lng: spot.lng,
        kind: spot.kind,
        address: spot.address || '',
      })
    lsSet('-pins', next)
    previewStop(spot, id)
    notice(remove ? '已从收藏移除' : '已收藏到这台设备')
    return
  }
  if (a === 'append' && focusPoint && writable()) {
    const { p: spot } = focusPoint
    const item = {
      id: uid(),
      day,
      title: spot.title.slice(0, 120),
      time: '',
      address: spot.address || '',
      kind: spot.kind || '景点',
      note: '',
      lat: spot.lat,
      lng: spot.lng,
    }
    if (d.items.some((x) => x.day === day && x.lat === spot.lat && x.lng === spot.lng))
      return notice('这一天已经有该地点。')
    setSheet('half')
    await change('添加了「' + item.title + '」', (doc) => doc.items.push(item))
    notice('已加入第 ' + (day + 1) + ' 天')
    return
  }
  if (a === 'startAt' && focusPoint) {
    const { p: spot } = focusPoint
    const seed = {
      title: spot.title.slice(0, 60) + '之旅',
      destination: spot.title.slice(0, 120),
      cover: 'hero',
      start: today(),
      end: addDay(today(), 2),
      budget: 0,
      currency: 'CNY',
      people: [actor()],
      checks: checklist(),
      notes: [],
      bookings: [],
      expenses: [],
      items: [
        {
          id: uid(),
          day: 0,
          title: spot.title.slice(0, 120),
          time: '',
          address: spot.address || '',
          kind: spot.kind || '景点',
          note: '',
          lat: spot.lat,
          lng: spot.lng,
        },
      ],
    }
    return openTrip(false, seed)
  }

  if (a === 'new') return openTrip()
  if (a === 'home') return go('')
  if (a === 'reload') {
    void route()
    return
  }
  if (a === 'tryRelay') {
    void route('https')
    return
  }
  if (a === 'packShare' && isLocal()) return packs.share(current)
  if (a === 'packLoad') return packs.importPack()
  if (a === 'import') return doImport()
  if (a === 'join')
    return modal(
      '加入协作',
      input('url', '粘贴邀请链接或邀请码', '', 'placeholder="#join/…" required') +
        '<p class="tip">请让发起人保持行程在前台。兼容邀请在需要时会通过 ppng.io 转发加密数据。</p>' +
        B('packLoad', '接收行程副本', 'Download', 'plain small'),
      '加入行程',
      (o) => {
        if (o.url.includes('#pack/')) return packs.receive(o.url)
        const m = o.url.match(/#join\/[a-f0-9-]{36}\/[a-f0-9]{48}(?:\/[hm])?$/)
        if (!m) throw Error('请粘贴完整的邀请链接或邀请码。')
        close()
        go(m[0].slice(1))
      },
    )
  if (a === 'credits') return attribution()
  if (a === 'help') return help()
  if (a === 'crew') return showCrew()
  if (a === 'profile') return profile()
  if (['trip', 'sample'].includes(a)) {
    if (a === 'trip' && current?.id === p) {
      close()
      setSheet('half')
      return
    }
    close()
    return go(a + '/' + p)
  }
  if (!current) return
  if (a === 'use') return openTrip(false, structuredClone(d))
  if (a === 'day') {
    allDays = p === 'all'
    if (!allDays) day = +p
    if (isLocal())
      try {
        sessionStorage.setItem(storage + '-last-' + current.id, String(day))
      } catch {}
    return renderTrip()
  }
  if (a === 'tab') {
    setSheet(p === 'items' ? 'half' : 'full')
    tab = p
    renderTrip()
    $('.drawerBody').scrollTop = 0
    return
  }
  if (a === 'more') return more()
  if (a === 'focus') {
    const item = d.items.find((x) => x.id === p)
    day = item.day
    allDays = false
    renderTrip()
    return showPoint(item, item.id)
  }
  if (a === 'backup') {
    if (attachments(d).reduce((n, x) => n + (x.size || 0), 0) > 110 * 1024 * 1024)
      throw Error('附件较多，请单独下载。')
    saveFile(
      d.title + '-含附件备份.json',
      new Blob([JSON.stringify(await backup(current))], { type: 'application/json' }),
    )
    return close()
  }
  if (a === 'gpx' || a === 'csv') {
    saveFile(d.title + '.' + a, a === 'gpx' ? gpx(d) : csv(d))
    return close()
  }
  if (a === 'export') {
    saveFile(d.title + '.json', new Blob([JSON.stringify(dataCopy(), null, 2)], { type: 'application/json' }))
    return close()
  }
  if (a === 'duplicate') return openTrip(false, { ...dataCopy(), title: d.title + ' 副本' })
  if (a === 'print') {
    close()
    const prev = [tab, allDays]
    tab = 'items'
    allDays = true
    renderTrip()
    window.print()
    ;[tab, allDays] = prev
    return renderTrip()
  }
  if (a === 'ics') return ics()
  if (a === 'file') {
    const f = d[tab].find((t) => t.id === p)?.file
    if (!f) return
    const blob = await readFile(current.id, f.id)
    if (!blob) throw Error('没有找到该附件。')
    return saveFile(f.name, blob)
  }
  if (!writable()) return
  if (a === 'track') return loadTrack()
  if (a === 'prev' || a === 'next') return reorder(p, a)
  if (a === 'optimize') return optimize()
  if (a === 'undo' && undo) {
    const back = undo
    await change('撤销了上一步', (obj) => Object.assign(obj, back))
    undo = null
    renderTrip()
    return
  }
  if (a === 'add') return entry()
  if (a === 'edit') return entry(p)
  if (a === 'settings') return openTrip(true)
  if (a === 'remove') {
    const e = d[tab].find((x) => x.id === p),
      oldTab = tab
    return ask('删除' + names[tab], '确认删除「' + h(e.title) + '」吗？', '删除', async () => {
      await change('删除了' + names[oldTab], (obj) => (obj[oldTab] = obj[oldTab].filter((x) => x.id !== p)))
    })
  }
  if (a === 'tick')
    return change('更新了清单', (obj) => {
      const x = obj.checks.find((x) => x.id === p)
      x.done = !x.done
    })
  if (a === 'kit') return change('添加了行前清单', (obj) => (obj.checks = checklist()))
  if (a === 'end') {
    resetRoom()
    close()
    renderTrip()
    notice('已结束协作，行程仍保存在本机。')
    return
  }
  if (a === 'share') return share()
  if (a === 'copy') {
    const field = $('#url-' + p)
    field.select()
    try {
      await navigator.clipboard.writeText(field.value)
      $('#error').textContent = '邀请链接已复制'
    } catch {
      $('#error').textContent = '已选中链接，请手动复制'
    }
    $('#error').style.color = 'var(--teal)'
    return
  }
  if (a === 'grant') {
    if (q !== 'enable' && !confirm('现有链接将立即失效，确认继续吗？')) return
    room.reset(p, q)
    status()
    share()
    return
  }
  if (a === 'delete' && isLocal())
    return ask('删除行程', '删除「' + h(d.title) + '」及关联的附件？此操作无法撤销。', '确定删除', async () => {
      await storeTrip(current, current.version, [], true)
      notifier?.postMessage(current.id)
      close()
      go('')
    })
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-a]')
  if (btn) {
    e.preventDefault()
    locked(() => action(...btn.dataset.a.split(':')))
  }
})
route()
