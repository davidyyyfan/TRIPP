// WGS84 input. Web Mercator for tiles, lines and inverse click positions.
const jmLimit = (v, low, high) => Math.min(high, Math.max(low, v))
const jmWrap = (x, n = 1) => ((x % n) + n) % n
function jmProject(lat, lng) {
  return [
    (lng + 180) / 360,
    (1 - Math.asinh(Math.tan((jmLimit(lat, -85.05112878, 85.05112878) * Math.PI) / 180)) / Math.PI) / 2,
  ]
}
function jmInverse(x, y) {
  return [(Math.atan(Math.sinh(Math.PI * (1 - 2 * jmLimit(y, 0, 1)))) * 180) / Math.PI, jmWrap(x) * 360 - 180]
}
const jmValid = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180
function jmEl(tag, cls, text) {
  const node = document.createElement(tag)
  node.className = cls
  if (text != null) node.textContent = text
  return node
}
function jmLink(href, text) {
  const a = jmEl('a', 'jm-link', text)
  a.href = href
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  return a
}
function jmButton(text, label, fn, cls = '') {
  const b = jmEl('button', 'jm-btn ' + cls, text)
  b.type = 'button'
  b.title = label
  b.setAttribute('aria-label', label)
  b.addEventListener('click', fn)
  return b
}
function jmIcon(path) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg'),
    p = document.createElementNS(ns, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  p.setAttribute('d', path)
  svg.append(p)
  return svg
}
function jmAmap(p) {
  const args = new URLSearchParams({
    position: p.lng + ',' + p.lat,
    name: p.title || '标记地点',
    coordinate: 'wgs84',
    src: 'xingji',
    callnative: '0',
  })
  return jmLink('https://uri.amap.com/marker?' + args, '高德地图')
}
function jmBounds(projected) {
  if (!projected.length) return { center: jmProject(34.3, 108.9), dx: 1, dy: 1 }
  const x = projected.map((p) => jmWrap(p[0])).sort((a, b) => a - b)
  let gap = -1,
    start = 0,
    low = 1,
    high = 0
  for (let i = 0; i < x.length; i++) {
    const next = x[i + 1] ?? x[0] + 1
    if (next - x[i] > gap) {
      gap = next - x[i]
      start = next
    }
    low = Math.min(low, projected[i][1])
    high = Math.max(high, projected[i][1])
  }
  return { center: [jmWrap(start + (1 - gap) / 2), (low + high) / 2], dx: 1 - gap, dy: high - low }
}
// Minimal read-only OpenMapTiles renderer for file:// where there is no web referrer.
// https://mapbox.github.io/vector-tile-spec/ • https://openmaptiles.org/schema/
const jmDecoder = new TextDecoder()
function jmReader(bytes) {
  let i = 0
  function uint() {
    let n = 0
    for (let p = 0; p < 70 && i < bytes.length; p += 7) {
      const v = bytes[i++]
      n += (v & 127) * 2 ** p
      if (v < 128) return n
    }
    throw Error('Invalid vector tile')
  }
  return {
    more: () => i < bytes.length,
    uint,
    fields(cb) {
      while (i < bytes.length) {
        const tag = uint(),
          code = tag & 7
        let v
        if (code === 0) v = uint()
        else if (code === 2) {
          const len = uint()
          v = bytes.subarray(i, i + len)
          i += len
        } else if (code === 1 || code === 5) i += code === 1 ? 8 : 4
        else throw Error('Unknown wire type')
        if (i > bytes.length) throw Error('Truncated vector tile')
        cb(tag >>> 3, v)
      }
    },
  }
}
import kyoto from './kyoto.json'
const jmTileCache = new Map()
let jmTemplate
async function jmVector(canvas, z, x, y) {
  const l = Math.min(14, Math.max(0, z - 1)),
    scale = 2 ** (z - l)
  const id = [l, Math.floor(x / scale), Math.floor(y / scale)].join('/')
  const preloaded = kyoto[id] && typeof DecompressionStream !== 'undefined'
  if (!preloaded && !jmTemplate)
    jmTemplate = fetch('https://tiles.openfreemap.org/planet', {
      credentials: 'omit',
      signal: AbortSignal.timeout(10000),
    })
      .then((r) => r.json())
      .then((json) => {
        const template = json.tiles[0]
        if (!template.startsWith('https://tiles.openfreemap.org/')) throw Error('Invalid tile URL')
        return template
      })
      .catch((e) => {
        jmTemplate = null
        throw e
      })
  const url = preloaded ? null : (await jmTemplate).replace('{z}/{x}/{y}', id)
  if (!canvas.isConnected) return
  if (!jmTileCache.has(id)) {
    if (jmTileCache.size >= 28) jmTileCache.delete(jmTileCache.keys().next().value)
    jmTileCache.set(
      id,
      (preloaded
        ? Promise.resolve(
            new Response(
              new Blob([Uint8Array.from(atob(kyoto[id]), (c) => c.charCodeAt(0))])
                .stream()
                .pipeThrough(new DecompressionStream('gzip')),
            ),
          )
        : fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(15000) })
      )
        .then(async (r) => {
          if (!r.ok) throw Error('Map tile unavailable')
          const bytes = new Uint8Array(await r.arrayBuffer())
          const layers = new Map()
          jmReader(bytes).fields((f, v) => {
            if (f !== 3) return
            let name = '',
              extent = 4096
            const keys = [],
              values = [],
              features = []
            jmReader(v).fields((k, b) => {
              if (k === 1) name = jmDecoder.decode(b)
              if (k === 2) features.push(b)
              if (k === 3) keys.push(jmDecoder.decode(b))
              if (k === 4) jmReader(b).fields((t, d) => values.push(t === 1 ? jmDecoder.decode(d) : d))
              if (k === 5) extent = b
            })
            layers.set(name, { keys, values, features, extent })
          })
          return layers
        })
        .catch((e) => {
          jmTileCache.delete(id)
          throw e
        }),
    )
  }
  const layers = await jmTileCache.get(id)
  if (!canvas.isConnected) return
  canvas.width = canvas.height = 512
  const c = canvas.getContext('2d')
  c.scale(2, 2)
  c.fillStyle = '#f9f6eb'
  c.fillRect(0, 0, 256, 256)
  c.lineJoin = c.lineCap = 'round'
  const labels = [],
    paths = new Map()
  const signed = (n) => (n >>> 1) ^ -(n & 1)
  for (const name of [
    'landcover',
    'landuse',
    'park',
    'water',
    'waterway',
    'building',
    'transportation',
    'boundary',
    'place',
    'water_name',
    'transportation_name',
    'poi',
  ]) {
    const layer = layers.get(name)
    if (!layer || (name === 'building' && z < 16) || (name === 'poi' && z < 16)) continue
    const { keys, values, features, extent } = layer
    const s = (scale * 256) / extent,
      ox = (x % scale) * 256,
      oy = (y % scale) * 256
    for (const f of features) {
      let tags, type, geom
      jmReader(f).fields((t, v) => {
        if (t === 2) tags = v
        if (t === 3) type = v
        if (t === 4) geom = v
      })
      if (!geom) continue
      const a = Object.create(null)
      if (tags) {
        const k = jmReader(tags)
        while (k.more()) a[keys[k.uint()]] = values[k.uint()]
      }
      const cl = a.class,
        text = a['name:zh'] || a.name || a['name:en']
      const label = ['place', 'water_name', 'transportation_name', 'poi'].includes(name)
      if (label && !(text && text.length < 26)) continue
      let color,
        width = 0,
        priority = 0
      if (!label) {
        if (name === 'water') color = '#7dd4fb'
        if (name === 'waterway') {
          color = '#74c8f2'
          width = z > 12 ? 1.8 : 1
        }
        if (name === 'park') color = '#b3edaa'
        if (name === 'landcover')
          color = cl === 'wood' ? '#9ce0aa' : cl === 'grass' ? '#b6edac' : cl === 'sand' ? '#f6eacb' : null
        if (name === 'landuse')
          color = ['park', 'cemetery', 'garden', 'grass'].includes(cl)
            ? '#c5efb9'
            : ['residential', 'commercial', 'retail', 'industrial'].includes(cl)
              ? '#eeede9'
              : null
        if (name === 'building') color = '#e5e3e2'
        if (name === 'boundary') {
          color = '#b39fbe'
          width = a.admin_level <= 2 ? 1.5 : 0.6
        }
        if (name === 'transportation') {
          const major = ['motorway', 'trunk', 'primary', 'secondary'].includes(cl)
          const rail = ['rail', 'transit'].includes(cl)
          const path = ['path', 'track', 'service'].includes(cl)
          if (path && z < 14) continue
          priority = major ? 2 : 1
          color = major ? '#ffcd75' : rail ? '#c4bfce' : path ? '#ffffffe6' : '#fff'
          width = rail
            ? 1.25
            : Math.max(major ? 1.5 : 0.8, Math.min(13, 2 ** ((z - 12) / 2) * (major ? 2.2 : path ? 0.6 : 1.45)))
        }
        if (!color) continue
      }
      const g = jmReader(geom),
        vertices = []
      let px = 0,
        py = 0,
        minx = Infinity,
        miny = Infinity,
        maxx = -Infinity,
        maxy = -Infinity
      while (g.more()) {
        const command = g.uint(),
          mode = command & 7,
          count = command >>> 3
        if (mode === 7) {
          vertices.push([7])
          continue
        }
        if (mode !== 1 && mode !== 2) throw Error('Invalid path')
        for (let n = 0; n < count; n++) {
          px += signed(g.uint())
          py += signed(g.uint())
          const tx = px * s - ox,
            ty = py * s - oy
          minx = Math.min(minx, tx)
          maxx = Math.max(maxx, tx)
          miny = Math.min(miny, ty)
          maxy = Math.max(maxy, ty)
          vertices.push([mode, tx, ty])
        }
      }
      if (minx > 263 || miny > 263 || maxx < -7 || maxy < -7) continue
      if (label) {
        const middle = vertices[Math.floor(vertices.length / 2)]
        if (middle?.length === 3)
          labels.push({
            name,
            text,
            x: middle[1],
            y: middle[2],
            rank:
              (name === 'place' ? 0 : name === 'water_name' ? 20 : name === 'transportation_name' ? 40 : 60) +
              (Number(a.rank) || 0),
          })
        continue
      }
      const key = name + color + width
      if (!paths.has(key)) paths.set(key, { path: new Path2D(), width, color, priority })
      const { path } = paths.get(key)
      for (const [mode, x, y] of vertices)
        if (mode === 1) path.moveTo(x, y)
        else if (mode === 2) path.lineTo(x, y)
        else path.closePath()
    }
  }
  for (const { path, width, color } of [...paths.values()].sort((a, b) => a.priority - b.priority)) {
    if (width) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke(path)
    } else {
      c.fillStyle = color
      c.fill(path)
    }
  }
  const used = []
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const { name, text, x, y } of labels.sort((a, b) => a.rank - b.rank)) {
    c.font = name === 'place' ? '650 10px system-ui' : '500 9px system-ui'
    const half = c.measureText(text).width / 2 + 3
    if (
      x < half ||
      x > 256 - half ||
      y < 10 ||
      y > 246 ||
      used.some((l) => Math.abs(l.y - y) < 31 && Math.abs(l.x - x) < l.half + half + 4)
    )
      continue
    c.strokeStyle = '#ffffffec'
    c.lineWidth = 3
    c.strokeText(text, x, y)
    c.fillStyle = name === 'water_name' ? '#4988ae' : name === 'poi' ? '#747381' : '#818697'
    c.fillText(text, x, y)
    used.push({ x, y, half })
  }
}
const jmRoadCache = new Map()
let jmLastRoute = 0
export function mountMap(
  element,
  {
    points = [],
    onPick,
    onSelect,
    height = 350,
    api,
    snap,
    stylePin,
    onMapTap,
    onLongPress,
    startMode = 'car',
    onMode,
  } = {},
) {
  const valid = points.filter((p) => p && jmValid(p.lat, p.lng))
  const coords = valid.map((p) => jmProject(p.lat, p.lng))
  let bounds = jmBounds(coords),
    road = null,
    routeJob = null
  const root = jmEl('div', 'jm-map')
  const pane = jmEl('div', 'jm-pane' + (onPick ? ' jm-picking' : ''))
  pane.style.height = Math.max(176, (Number(height) || 350) - 50) + 'px'
  pane.tabIndex = 0
  pane.setAttribute('role', 'region')
  pane.setAttribute(
    'aria-label',
    '行程路线地图。方向键平移，加减键缩放' + (onPick ? '，回车选择中心位置。' : '。'),
  )
  const base = jmEl('div', 'jm-tiles'),
    layer = jmEl('div', 'jm-markers')
  base.setAttribute('aria-hidden', 'true')
  const route = jmIcon('')
  route.classList.add('jm-route')
  const line = route.firstChild,
    glow = line.cloneNode()
  route.insertBefore(glow, line)
  const message = jmEl('div', 'jm-status', onPick ? '点击地图选点' : '正在加载地图')
  const copy = jmEl('div', 'jm-attribution')
  const vector = !element.dataset.tileUrl
  if (vector)
    copy.append(
      jmLink('https://openfreemap.org/', 'OpenFreeMap'),
      ' · ',
      jmLink('https://openmaptiles.org/', '© OpenMapTiles'),
      ' ',
    )
  copy.append(
    jmLink('https://www.openstreetmap.org/copyright', '© OpenStreetMap'),
    ' · ',
    jmLink('https://www.openstreetmap.org/fixthemap', '纠错'),
  )
  const toolbar = jmEl('div', 'jm-toolbar')
  const footer = jmEl('div', 'jm-footer')
  pane.append(base, route, layer, message, toolbar, copy)
  root.append(pane, footer)
  element.replaceChildren(root)
  let center = bounds.center.slice(),
    z = 3,
    w = 0,
    h = 0,
    active = snap ? -1 : 0,
    pin = null
  let disposed = false,
    frame = 0,
    visible = true,
    fitted = true,
    zoomRefresh = 0
  const tiles = new Map(),
    touches = new Map()
  let pinch = 0,
    drag = false
  const edge = () =>
    snap && w > 780 ? document.querySelector('.snapSheet')?.getBoundingClientRect().right || 0 : 0
  const lift = () => (snap && w <= 780 ? Math.min(0.43 * h, 362) : 0)
  const tileSize = () =>
    snap && w <= 780 && z === 14
      ? Math.round(256 * jmLimit(Math.min((h - lift() - 151) / 125, (w - 96) / 120), 1, 1.78))
      : snap && w > 780 && z >= 13
        ? Math.round(256 * jmLimit(Math.min((h - 288) / 275, (w - edge() - 198) / 251), 1, 1.77))
        : 256
  const world = () => tileSize() * 2 ** z
  let mapOffset = 0,
    up = 0
  const screen = ([x, y]) => [
    (jmWrap(x - center[0] + 0.5) - 0.5) * world() + w / 2 + mapOffset,
    (y - center[1]) * world() + h / 2 - up,
  ]
  const tileUrl = element.dataset.tileUrl
  function tileState() {
    if (disposed) return
    const entries = [...tiles.values()]
    const any = entries.some((t) => t.dataset.state === 'ready')
    const fail = entries.some((t) => t.dataset.state === 'error')
    message.hidden = any && !fail && !onPick
    message.textContent = fail
      ? any
        ? '部分底图未加载'
        : valid.length
          ? '路线示意 · 底图未加载'
          : '底图未加载'
      : onPick
        ? '点击地图选点'
        : '正在加载地图'
    if (fail) {
      const retry = jmButton(
        '重试',
        '重新加载底图',
        () => {
          for (const [k, t] of tiles)
            if (t.dataset.state === 'error') {
              t.remove()
              tiles.delete(k)
            }
          draw()
        },
        'jm-retry',
      )
      message.append(retry)
    }
  }
  function drawTiles(ox, oy) {
    const side = tileSize()
    const inView = new Set(),
      n = 2 ** z
    for (let j = Math.max(0, Math.floor(oy / side)); j < Math.min(n, Math.ceil((oy + h) / side)); j++) {
      for (let i = Math.floor(ox / side); i < Math.ceil((ox + w) / side); i++) {
        const key = [z, i, j].join('/')
        inView.add(key)
        let tile = tiles.get(key)
        if (!tile && visible && !touches.size && !zoomRefresh) {
          tile = jmEl(vector ? 'canvas' : 'img', 'jm-tile')
          tile.alt = ''
          tile.draggable = false
          tile.referrerPolicy = 'strict-origin-when-cross-origin'
          tile.dataset.state = 'loading'
          tile.onload = () => {
            tile.dataset.state = 'ready'
            tileState()
          }
          tile.onerror = () => {
            tile.dataset.state = 'error'
            tileState()
          }
          base.append(tile)
          tiles.set(key, tile)
          if (vector)
            jmVector(tile, z, jmWrap(i, n), j).then(
              () => tile.onload?.(),
              () => tile.onerror?.(),
            )
          else
            tile.src = tileUrl
              .replace('{z}', String(z))
              .replace('{x}', String(jmWrap(i, n)))
              .replace('{y}', String(j))
        }
        if (tile) {
          tile.style.width = tile.style.height = side + 'px'
          tile.style.transform =
            'translate(' + Math.round(i * side - ox) + 'px,' + Math.round(j * side - oy) + 'px)'
        }
      }
    }
    for (const [key, tile] of tiles)
      if (!inView.has(key)) {
        tile.onload = tile.onerror = null
        tile.remove()
        tiles.delete(key)
      }
    tileState()
  }
  function select(i, silent = false) {
    active = jmWrap(i, valid.length)
    pin = null
    const [x, y] = screen(coords[active])
    if (x < 55 + edge() || x > w - 64 || y < 105 || y > h - (snap ? Math.max(280, lift()) : 22)) {
      center = coords[active].slice()
      fitted = false
    }
    draw()
    caption()
    if (!silent) onSelect?.(valid[active].id)
  }
  const markers = valid.map((p, i) => {
    const b = jmButton(String(i + 1), i + 1 + ' · ' + p.title, () => select(i), 'jm-marker')
    stylePin?.(b, p, i)
    layer.append(b)
    return b
  })
  const picked = jmEl('div', 'jm-picked')
  picked.hidden = true
  layer.append(picked)
  function caption() {
    footer.replaceChildren()
    const p = pin || valid[active]
    if (!p) {
      footer.append(
        jmEl('small', '', onPick ? '拖动或放大后，在地图上点击定位' : '添加带坐标的地点后即可查看路线'),
      )
      return
    }
    const title = jmEl('span', 'jm-location', pin ? p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) : p.title)
    title.title = title.textContent
    if (!pin && valid.length > 1) {
      footer.append(
        jmButton('‹', '上一站', () => select(active - 1)),
        jmEl('span', 'jm-count', active + 1 + '/' + valid.length),
        jmButton('›', '下一站', () => select(active + 1)),
      )
    }
    footer.append(title, jmAmap(p))
  }
  function draw() {
    if (disposed || !w || !h) return
    mapOffset = edge() / 2
    up = lift() / 2 - (snap ? (w <= 780 ? 22 : 12) : 0)
    const unit = world()
    drawTiles(center[0] * unit - w / 2 - mapOffset, center[1] * unit - h / 2 + up)
    route.setAttribute('viewBox', '0 0 ' + w + ' ' + h)
    coords.forEach((p, i) => {
      const [x, y] = screen(p),
        m = markers[i]
      m.style.left = x + 'px'
      m.style.top = y + 'px'
      if (snap) {
        m.classList.toggle(
          'tiny',
          valid.length > 8 || z < 13 || (z < 15 && w <= 780 && valid.length > 3 && tileSize() < 369),
        )
        m.classList.toggle('onLeft', i === 3 && valid.length === 4)
        m.classList.toggle('onRight', i === 2 && valid.length === 4)
      }
      m.setAttribute('aria-pressed', String(!pin && active === i))
    })
    let last
    const path = (road?.coords || coords)
      .map((p) => {
        const [x, y] = screen(p),
          start = last == null || Math.abs(last - x) > world() / 2
        last = x
        return (start ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1)
      })
      .join('')
    route.classList.toggle('jm-road', !!road)
    line.setAttribute('d', path)
    glow.setAttribute('d', path)
    picked.hidden = !pin
    if (pin) {
      const [x, y] = screen(jmProject(pin.lat, pin.lng))
      picked.style.left = x + 'px'
      picked.style.top = y + 'px'
    }
    zoomIn.disabled = z >= 18
    zoomOut.disabled = z <= 1
  }
  function fit() {
    fitted = true
    center = bounds.center.slice()
    z = valid.length
      ? jmLimit(
          Math.floor(
            Math.log2(
              Math.min(
                Math.max(50, w - edge() - (snap && w > 780 ? 182 : 110)) / Math.max(bounds.dx, 1e-9),
                Math.max(60, h - lift() - (snap ? (w > 780 ? 260 : 177) : 110)) / Math.max(bounds.dy, 1e-9),
              ) / tileSize(),
            ),
          ),
          1,
          15,
        )
      : 3
    draw()
  }
  function zoom(delta, x = w / 2 + mapOffset, y = h / 2 - up) {
    const before = world()
    z = jmLimit(z + delta, 1, 18)
    center[0] = jmWrap(center[0] + (x - w / 2 - mapOffset) * (1 / before - 1 / world()))
    center[1] = jmLimit(center[1] + (y - h / 2 + up) * (1 / before - 1 / world()), 0, 1)
    fitted = false
    clearTimeout(zoomRefresh)
    zoomRefresh = setTimeout(() => {
      zoomRefresh = 0
      draw()
    }, 110)
    draw()
  }
  const zoomIn = jmButton('+', '放大地图', () => zoom(1)),
    zoomOut = jmButton('−', '缩小地图', () => zoom(-1))
  const recenter = jmButton('', '查看全部地点', fit)
  recenter.append(
    jmIcon(
      'M9 4H5a1 1 0 0 0-1 1v4m11-5h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m6 0h4a1 1 0 0 0 1-1v-4M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
    ),
  )
  toolbar.append(zoomIn, zoomOut, recenter)
  if (!onPick && valid.length > 1) {
    const panel = jmEl('div', 'jm-directions')
    const modes = { car: '驾车', foot: '步行', bike: '骑行' }
    const mode = jmEl('select', 'jm-mode')
    mode.setAttribute('aria-label', '出行方式')
    for (const [k, title] of Object.entries(modes)) mode.add(new Option(title, k))
    mode.value = startMode
    const info = jmEl('div', 'jm-summary')
    info.setAttribute('role', 'status')
    const legs = jmEl('details', 'jm-legs')
    const cacheId = () => mode.value + '|' + valid.map((p) => p.lng.toFixed(6) + ',' + p.lat.toFixed(6)).join(';')
    const summary = ({ distance, duration }) => {
      const mins = duration > 0 ? Math.max(1, Math.round(duration / 60)) : 0
      const t =
        mins >= 60 ? Math.floor(mins / 60) + '小时' + (mins % 60 ? (mins % 60) + '分钟' : '') : mins + '分钟'
      return (
        (distance < 1000 ? Math.round(distance) + ' 米' : (distance / 1000).toFixed(1) + ' 公里') + ' · 约 ' + t
      )
    }
    function display(result, hint) {
      road = result || null
      bounds = jmBounds(result ? coords.concat(result.coords) : coords)
      fit()
      info.textContent = road ? modes[mode.value] + '全程 ' + summary(road) : hint || '虚线仅示意有坐标的地点顺序'
      for (const el of document.querySelectorAll('[data-leg]')) {
        const leg = road?.legs[Number(el.dataset.leg)]
        el.hidden = !leg
        el.textContent = leg ? modes[mode.value] + ' · ' + summary(leg) : ''
      }
      legs.open = false
      legs.hidden = !road
      legs.replaceChildren()
      if (!road) return
      legs.append(jmEl('summary', '', '逐段查看 · ' + road.legs.length + ' 段'))
      road.legs.forEach((segment, i) => {
        const row = jmEl('div', 'jm-leg')
        row.append(
          jmEl('span', '', i + 1 + ' ' + valid[i].title + ' → ' + valid[i + 1].title),
          jmEl('b', '', summary(segment)),
        )
        legs.append(row)
      })
      const exportGPX = jmButton(
        '导出 GPX 轨迹',
        '导出路线概览 GPX 轨迹',
        () => {
          const xml = (s) =>
            String(s ?? '')
              .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;')
          const waypoint = valid
            .map(
              (p) =>
                '<wpt lat="' +
                p.lat.toFixed(6) +
                '" lon="' +
                p.lng.toFixed(6) +
                '"><name>' +
                xml(p.title) +
                '</name></wpt>',
            )
            .join('\n')
          const track = road.coords
            .map(([x, y]) => {
              const [lat, lng] = jmInverse(x, y)
              return '<trkpt lat="' + lat.toFixed(6) + '" lon="' + lng.toFixed(6) + '"/>'
            })
            .join('\n')
          const gpx =
            '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Trip Planner" xmlns="http://www.topografix.com/GPX/1/1"><metadata><desc>© OpenStreetMap contributors · ODbL · https://www.openstreetmap.org/copyright · OSRM / FOSSGIS</desc></metadata>\n' +
            waypoint +
            '\n<trk><name>' +
            modes[mode.value] +
            '路线概览</name><trkseg>\n' +
            track +
            '\n</trkseg></trk></gpx>'
          const link = document.createElement('a')
          link.href = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' }))
          link.download = modes[mode.value] + '路线概览.gpx'
          document.body.appendChild(link)
          link.click()
          link.remove()
          setTimeout(() => URL.revokeObjectURL(link.href), 30000)
        },
        'jm-export',
      )
      legs.append(exportGPX, jmEl('small', 'jm-privacy', '包含标记点和简化的路线，仅供行程规划。'))
      const offsets = road.offsets.flatMap((offset, i) =>
        offset > 80 ? ['第 ' + (i + 1) + ' 站约 ' + Math.round(offset) + ' 米'] : [],
      )
      if (offsets.length) info.append(jmEl('small', '', '站点与道路有偏差，' + offsets.join('、')))
    }
    const calculate = jmButton(
      '计算路线',
      '计算路线',
      async () => {
        if (routeJob || disposed) return
        if (valid.length > 25) {
          display(null, '一次最多 25 站，请按天查看')
          return
        }
        const id = cacheId()
        if (jmRoadCache.has(id)) {
          display(jmRoadCache.get(id))
          return
        }
        if (Date.now() - jmLastRoute < 1200) {
          display(null, '请稍后再试，当前为直线示意')
          return
        }
        jmLastRoute = Date.now()
        mode.disabled = calculate.disabled = true
        routeJob = new AbortController()
        const timer = setTimeout(() => routeJob?.abort(), 15000)
        display(null, '正在按站点顺序计算路线…')
        try {
          const url =
            'https://routing.openstreetmap.de/routed-' +
            mode.value +
            '/route/v1/driving/' +
            id.split('|')[1] +
            '?geometries=geojson&overview=simplified'
          const res = await fetch(url, {
            credentials: 'omit',
            signal: routeJob.signal,
            referrerPolicy: 'strict-origin-when-cross-origin',
          })
          const json = await res.json()
          if (disposed) return
          if (json.code === 'NoRoute' || json.code === 'NoSegment') {
            display(null, '未找到连通线路，请调整地点。当前为直线示意')
            return
          }
          const r = json.routes?.[0],
            geometry = r?.geometry?.coordinates
          const ok = (v) =>
            v && Number.isFinite(v.distance) && Number.isFinite(v.duration) && v.distance >= 0 && v.duration >= 0
          if (
            !res.ok ||
            json.code !== 'Ok' ||
            !ok(r) ||
            r.legs?.length !== valid.length - 1 ||
            !r.legs.every(ok) ||
            !geometry?.length ||
            !geometry.every(([x, y]) => jmValid(y, x))
          )
            throw Error('Route unavailable')
          const result = {
            coords: geometry.map(([x, y]) => jmProject(y, x)),
            distance: r.distance,
            duration: r.duration,
            legs: r.legs,
            offsets: (json.waypoints || []).map((w) => w.distance),
          }
          if (jmRoadCache.size >= 30) jmRoadCache.delete(jmRoadCache.keys().next().value)
          jmRoadCache.set(id, result)
          display(result)
        } catch {
          if (!disposed) display(null, '路线服务暂不可用，当前为直线示意。请稍后重试')
        } finally {
          clearTimeout(timer)
          routeJob = null
          mode.disabled = calculate.disabled = false
        }
      },
      'jm-go',
    )
    const controls = jmEl('div', 'jm-commands')
    controls.append(mode, calculate)
    const credit = jmEl('small', 'jm-privacy')
    credit.append(
      '计算时发送站点坐标至 ',
      jmLink('https://routing.openstreetmap.de/about.html', 'OSRM / FOSSGIS'),
      '，不含实时路况。',
    )
    mode.onchange = () => {
      onMode?.(mode.value)
      display(jmRoadCache.get(cacheId()))
    }
    panel.append(controls, info, legs, credit)
    root.append(panel)
    mode.onchange()
  }
  function pick(x, y) {
    if (!onPick) return
    const [a, b] = jmInverse(center[0] + (x - w / 2) / world(), center[1] + (y - h / 2) / world())
    pin = { title: '标记地点', lat: +a.toFixed(6), lng: +b.toFixed(6) }
    draw()
    caption()
    onPick(pin.lat, pin.lng)
  }
  function pan(dx, dy) {
    fitted = false
    center = [jmWrap(center[0] - dx / world()), jmLimit(center[1] - dy / world(), 0, 1)]
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        draw()
      })
  }
  const distance = () => {
    const [a, b] = touches.values()
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  let longTimer
  pane.onpointerdown = (e) => {
    if (e.target.closest('button,a') || e.button !== 0 || touches.size >= 2) return
    pane.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    drag = touches.size > 1
    clearTimeout(longTimer)
    if (onLongPress && !drag) {
      const box = pane.getBoundingClientRect()
      const x = e.clientX - box.left - w / 2 - mapOffset,
        y = e.clientY - box.top - h / 2 + up
      longTimer = setTimeout(() => {
        if (drag || disposed || touches.size !== 1) return
        drag = true
        const [a, b] = jmInverse(center[0] + x / world(), center[1] + y / world())
        onLongPress(+a.toFixed(6), +b.toFixed(6))
      }, 520)
    }
    if (drag) pinch = distance()
  }
  pane.onpointermove = (e) => {
    const old = touches.get(e.pointerId)
    if (!old) return
    const dx = e.clientX - old.x,
      dy = e.clientY - old.y
    if (!drag && Math.hypot(dx, dy) < 5) return
    drag = true
    old.x = e.clientX
    old.y = e.clientY
    if (touches.size === 1) pan(dx, dy)
    else if (distance() > pinch * 1.5 || distance() < pinch / 1.5) {
      const d = distance()
      zoom(d > pinch ? 1 : -1)
      pinch = d
    }
  }
  pane.onpointerup =
    pane.onpointercancel =
    pane.onlostpointercapture =
      (e) => {
        if (!touches.delete(e.pointerId)) return
        clearTimeout(longTimer)
        if (!drag && e.type === 'pointerup') {
          onMapTap?.()
          const r = pane.getBoundingClientRect()
          pick(e.clientX - r.left, e.clientY - r.top)
        }
        if (!touches.size) draw()
      }
  pane.addEventListener(
    'wheel',
    (e) => {
      if (!snap && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const r = pane.getBoundingClientRect()
      zoom(e.deltaY > 0 ? -1 : 1, e.clientX - r.left, e.clientY - r.top)
    },
    { passive: false },
  )
  pane.onkeydown = (e) => {
    if (e.target !== pane) return
    const move = { ArrowUp: [0, 70], ArrowDown: [0, -70], ArrowLeft: [70, 0], ArrowRight: [-70, 0] }
    if (move[e.key]) pan(...move[e.key])
    else if (e.key === '+' || e.key === '=') zoom(1)
    else if (e.key === '-') zoom(-1)
    else if (e.key === 'Enter' && onPick) pick(w / 2, h / 2)
    else return
    e.preventDefault()
  }
  function size() {
    w = pane.clientWidth
    h = pane.clientHeight
    if (fitted) fit()
    else draw()
  }
  const observer = new ResizeObserver(size)
  observer.observe(pane)
  let viewport
  if (typeof IntersectionObserver !== 'undefined') {
    visible = false
    viewport = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      if (visible) size()
    })
    viewport.observe(pane)
  }
  size()
  caption()
  if (api) {
    api.fit = () => {
      pin = null
      active = -1
      fit()
    }
    api.choose = (id) => {
      const i = valid.findIndex((p) => p.id === id)
      if (i >= 0) select(i, true)
    }
    api.jump = (p) => {
      active = -1
      pin = p
      center = jmProject(p.lat, p.lng)
      z = 15
      fitted = false
      draw()
    }
  }
  return () => {
    clearTimeout(longTimer)
    disposed = true
    routeJob?.abort()
    observer.disconnect()
    viewport?.disconnect()
    clearTimeout(zoomRefresh)
    cancelAnimationFrame(frame)
    for (const t of tiles.values()) t.onload = t.onerror = null
    root.remove()
  }
}

const jmSearchCache = new Map()
let jmLastSearch = 0
function jmParseCoords(q) {
  const m = /^\s*([+-]?\d{1,3}(?:\.\d+)?)\s*[,，;\s]\s*([+-]?\d{1,3}(?:\.\d+)?)\s*$/.exec(q)
  if (!m) return null
  let lat = +m[1],
    lng = +m[2]
  if (Math.abs(lat) > 90 && Math.abs(lng) <= 90) [lat, lng] = [lng, lat]
  if (!jmValid(lat, lng)) return false
  return { title: '地图选点', address: lat.toFixed(5) + ', ' + lng.toFixed(5), lat, lng }
}
function jmResults(features) {
  const list = []
  for (const feature of features) {
    const [lng, lat] = feature?.geometry?.coordinates ?? []
    const p = feature?.properties
    if (!jmValid(lat, lng) || !p) continue
    const title = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || p.city
    if (!title) continue
    const address = [...new Set([p.country, p.state, p.city, p.district, p.locality, p.street, p.housenumber])]
      .filter((x) => x && x !== title)
      .join(' · ')
    if (list.some((v) => v.title === title && v.address === address)) continue
    list.push({ title, address, lat, lng, domestic: ['CN', 'TW', 'MO', 'HK'].includes(p.countrycode) })
  }
  return list.sort((a, b) => Number(b.domestic) - Number(a.domestic)).slice(0, 6)
}
export function mountSearch(element, { onChoose, initial = '', places = [] } = {}) {
  let job,
    gone = false
  const root = jmEl('div', 'jm-search')
  const bar = jmEl('div', 'jm-search-bar')
  const input = jmEl('input', 'jm-query')
  input.type = 'search'
  input.placeholder = '地点名或纬度, 经度'
  input.maxLength = 120
  input.value = typeof initial === 'string' ? initial : initial?.title || ''
  input.autocomplete = 'off'
  input.setAttribute('aria-label', '搜索地点或输入 GPS 坐标')
  const feedback = jmEl('div', 'jm-search-note')
  feedback.setAttribute('role', 'status')
  const results = jmEl('div', 'jm-result-list')
  const button = jmButton('搜索', '搜索地点', send, 'jm-submit')
  const endpoint = element.dataset.searchUrl || 'https://photon.komoot.io/api/'
  const sources = jmEl('select', 'jm-provider')
  sources.setAttribute('aria-label', '地点数据来源')
  for (const [key, label] of [
    ['auto', '自动查找'],
    ['wiki', '地标'],
    ['city', '城市'],
    ['osm', '街道与地址'],
  ])
    sources.add(new Option(label, key))
  const explain = (source) => {
    if (source === 'city')
      feedback.replaceChildren(
        '城市中心坐标 · ',
        jmLink('https://open-meteo.com/en/docs/geocoding-api', 'Open-Meteo'),
        ' / ',
        jmLink('https://www.geonames.org/', 'GeoNames'),
      )
    else if (source === 'wiki')
      feedback.replaceChildren(
        '地标坐标 · ',
        jmLink('https://www.wikipedia.org/', '维基百科'),
        '，请核对同名地点。',
      )
    else if (source === 'osm')
      feedback.replaceChildren(
        '街道与地址 · ',
        jmLink('https://photon.komoot.io/', 'Photon'),
        ' · ',
        jmLink('https://www.openstreetmap.org/copyright', '© OpenStreetMap'),
      )
    else feedback.textContent = '在线查询会将关键词发至维基百科、Open-Meteo 或 Photon。也可粘贴 GPS 坐标。'
  }
  function show(list, source) {
    if (source) explain(source)
    else feedback.textContent = '请核对 GPS 坐标后选择'
    if (!list.length) feedback.prepend('未找到地点，可加上城市名再试。')
    for (const { title, address, lat, lng } of list) {
      const label = address || lat.toFixed(5) + ', ' + lng.toFixed(5)
      const choose = jmButton(
        '',
        title + ' ' + label,
        () => {
          input.value = title
          results.replaceChildren()
          feedback.textContent = '已选中 ' + title + ' · ' + lat.toFixed(5) + ', ' + lng.toFixed(5)
          onChoose?.({ title, address, lat, lng })
        },
        'jm-result',
      )
      choose.append(jmEl('strong', '', title), jmEl('small', '', label))
      results.append(choose)
    }
  }
  async function send(onlineOnly = false) {
    if (gone || job) return
    results.replaceChildren()
    const q = input.value.trim().slice(0, 120)
    if (!q) {
      feedback.textContent = '输入地点名，或输入 GPS 纬度和经度。'
      input.focus()
      return
    }
    const pair = jmParseCoords(q)
    if (pair === false) {
      feedback.textContent = '坐标超出范围，请按纬度、经度的顺序填写。'
      return
    }
    if (pair) {
      show([pair], false)
      return
    }
    if (onlineOnly !== true && sources.value === 'auto' && places.length) {
      const norm = (v) =>
        String(v || '')
          .replace(/\s+/g, '')
          .toLowerCase()
      const query = norm(q),
        matches = [],
        seen = new Set()
      for (const p of places) {
        if (!p || !jmValid(p.lat, p.lng) || !p.title) continue
        const t = norm(p.title),
          a = norm(p.address)
        if (!t.includes(query) && !a.includes(query) && !(a + t).includes(query)) continue
        const key = t + p.lat.toFixed(4) + p.lng.toFixed(4)
        if (!seen.has(key)) matches.push({ ...p, score: t === query ? 0 : t.includes(query) ? 1 : 2 })
        seen.add(key)
      }
      if (matches.length) {
        show(matches.sort((a, b) => a.score - b.score).slice(0, 6), false)
        feedback.replaceChildren(
          '已收录地点 · ',
          jmButton('继续在线查找', '继续在线查找', () => send(true), 'jm-more'),
        )
        return
      }
    }
    const key = endpoint + ' ' + sources.value + ' ' + q
    if (jmSearchCache.has(key)) {
      const { items, source } = jmSearchCache.get(key)
      show(items, source)
      return
    }
    if (Date.now() - jmLastSearch < 1300) {
      feedback.textContent = '搜索间隔太短，请稍后再试。'
      return
    }
    jmLastSearch = Date.now()
    const ctrl = new AbortController()
    job = ctrl
    feedback.textContent = '正在查找地点…'
    button.disabled = true
    try {
      let answered = false
      const chinese = /[\u3400-\u9fff]/.test(q)
      const order =
        sources.value === 'wiki' && !chinese
          ? ['translated', 'wiki']
          : sources.value !== 'auto'
            ? [sources.value]
            : chinese
              ? ['wiki', 'city', 'osm']
              : ['translated', 'city', 'wiki', 'osm']
      for (const source of order) {
        const timeout = new AbortController()
        const timer = setTimeout(() => timeout.abort(), order.length > 1 ? 5800 : 10000)
        const stop = () => timeout.abort()
        ctrl.signal.addEventListener('abort', stop)
        try {
          const url =
            source === 'osm'
              ? new URL(endpoint, document.baseURI)
              : source === 'city'
                ? new URL('https://geocoding-api.open-meteo.com/v1/search')
                : new URL(
                    'https://' + (chinese || source === 'translated' ? 'zh' : 'en') + '.wikipedia.org/w/api.php',
                  )
          const params =
            source === 'osm'
              ? { q, limit: '9' }
              : source === 'city'
                ? { name: q, count: 7, language: 'zh' }
                : source === 'translated'
                  ? {
                      origin: '*',
                      action: 'query',
                      titles: q,
                      redirects: 1,
                      prop: 'coordinates',
                      format: 'json',
                      formatversion: 2,
                      variant: 'zh-cn',
                    }
                  : {
                      origin: '*',
                      action: 'query',
                      generator: 'search',
                      gsrsearch: q,
                      gsrlimit: 12,
                      prop: 'coordinates',
                      format: 'json',
                      formatversion: 2,
                      ...(chinese ? { variant: 'zh-cn' } : {}),
                    }
          for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
          const res = await fetch(url, {
            credentials: 'omit',
            signal: timeout.signal,
            referrerPolicy: 'strict-origin-when-cross-origin',
          })
          if (!res.ok) continue
          const json = await res.json()
          if (gone || job !== ctrl) return
          if (json.error) continue
          let items
          if (source === 'osm') items = jmResults(json.features)
          else if (source === 'city')
            items = (json.results || []).map((p) => ({
              title: p.name,
              lat: p.latitude,
              lng: p.longitude,
              address: [...new Set([p.country, p.admin1, p.admin2, p.admin3])]
                .filter((s) => s && s !== p.name)
                .join(' · '),
            }))
          else {
            const norm = (s) => s.toLowerCase().replace(/\s+/g, '')
            const query = norm(q)
            items = (json.query?.pages || [])
              .sort((a, b) => a.index - b.index)
              .filter(
                (p) =>
                  p.coordinates?.length &&
                  (source === 'translated' ||
                    norm(p.title).includes(query) ||
                    query.includes(norm(p.title)) ||
                    (chinese && query.length > 3 && norm(p.title).includes(query.slice(-3))) ||
                    (p.index === 1 && sources.value === 'wiki')),
              )
              .map((p) => ({ title: p.title, address: '', lat: p.coordinates[0].lat, lng: p.coordinates[0].lon }))
          }
          answered = true
          items = items
            .filter((p) => typeof p.title === 'string' && p.title.trim() && jmValid(p.lat, p.lng))
            .slice(0, 7)
          if (!items.length) continue
          if (jmSearchCache.size >= 50) jmSearchCache.delete(jmSearchCache.keys().next().value)
          const provider = source === 'translated' ? 'wiki' : source
          jmSearchCache.set(key, { items, source: provider })
          show(items, provider)
          return
        } catch {
          if (gone || job !== ctrl) return
        } finally {
          clearTimeout(timer)
          ctrl.signal.removeEventListener('abort', stop)
        }
      }
      if (job === ctrl && !gone)
        feedback.textContent = answered
          ? '没有匹配的地点，请改用城市名、地标名或输入 GPS 坐标。'
          : '暂时连不上地点搜索，可手填地点或在地图上选点。'
    } finally {
      if (job === ctrl) {
        job = null
        button.disabled = false
      }
    }
  }
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault()
      e.stopPropagation()
      send()
    }
  }
  input.oninput = () => {
    job?.abort()
    job = null
    button.disabled = false
    results.replaceChildren()
    explain()
  }
  sources.onchange = input.oninput
  bar.append(sources, input, button)
  root.append(bar, feedback, results)
  element.replaceChildren(root)
  explain()
  return () => {
    gone = true
    job?.abort()
    root.remove()
  }
}
