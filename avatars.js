import { face, options } from './faces.js'
const labels = {
  hair: '发型',
  hairColor: '发色',
  skin: '肤色',
  expression: '表情',
  accessory: '配饰',
  outfit: '衣服',
  bg: '背景',
}
const keys = Object.keys(labels)
export function styleOnly(v) {
  const result = {}
  for (const k of keys) {
    const n = v?.[k]
    result[k] = Number.isInteger(n) && n >= 0 && n < options[k].length ? n : 0
  }
  return result
}
const safePhoto = (s) =>
  typeof s === 'string' && s.length <= 24000 && /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(s)
export function cleanProfile(v) {
  const id = typeof v?.id === 'string' && /^[0-9a-f-]{36}$/.test(v.id) ? v.id : ''
  const name = (typeof v?.name === 'string' ? v.name.trim().slice(0, 26) : '') || '旅伴' + id.slice(-4)
  const look = styleOnly(v?.look)
  if (safePhoto(v?.look?.photo)) look.photo = v.look.photo
  return { id, name, look }
}
export function portrait(v) {
  return safePhoto(v?.photo) ? '<img src="' + v.photo + '" alt="" draggable="false">' : face(styleOnly(v))
}

export function mountEditor(root, original, I) {
  let spec = styleOnly(original),
    photo = original?.photo || '',
    mode = photo ? 'photo' : 'diy',
    key = 'hair'
  let image = null,
    offX = 0,
    offY = 0,
    zoom = 1,
    drag,
    seq = 0,
    loading = false
  const q = (s) => root.querySelector(s)
  root.innerHTML =
    '<div class="avStage"><div class="avPreview"></div><button type="button" class="avMix" title="随机搭配">' +
    I('RefreshCw', 17) +
    ' 随机</button><button type="button" class="avReset" title="恢复原来的头像">' +
    I('RotateCcw', 17) +
    ' 还原</button></div>' +
    '<div class="avModes"><button type="button" data-mode="diy">捏个头像</button><button type="button" data-mode="photo">' +
    I('Camera', 17) +
    ' 照片头像</button></div>' +
    '<div class="avStyle"><div class="avTabs">' +
    keys.map((k) => '<button type="button" data-part="' + k + '">' + labels[k] + '</button>').join('') +
    '</div><div class="avList"></div></div><div class="avPhoto" hidden><input type="file" hidden accept="image/jpeg,image/png,image/webp"><label class="avZoom" hidden>缩放<input aria-label="缩放照片" type="range" min="1" max="4" value="1" step=".01"></label><button type="button" class="btn plain avUpload">' +
    I('Upload') +
    ' 选择照片</button><small class="avHelp"></small></div><div class="avError" role="alert"></div>'
  const preview = q('.avPreview'),
    picker = q('input[type=file]'),
    slider = q('input[type=range]'),
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = 180
  const ctx = canvas.getContext('2d', { alpha: false })
  const clamp = (x, max) => Math.max(-max, Math.min(x, max))
  function draw() {
    const scale = (180 * zoom) / Math.min(image.width, image.height)
    const w = image.width * scale,
      h = image.height * scale
    offX = clamp(offX, (w - 180) / 2)
    offY = clamp(offY, (h - 180) / 2)
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 180, 180)
    ctx.drawImage(image, 90 - w / 2 + offX, 90 - h / 2 + offY, w, h)
  }
  function choices() {
    q('.avList').innerHTML = options[key]
      .map(({ label, color }, i) => {
        const variant = { ...spec, [key]: i }
        if (['hair', 'expression'].includes(key)) variant.accessory = 1
        const el = color ? '<span style="background:' + color + '"></span>' : face(variant)
        return (
          '<button type="button" aria-label="' +
          label +
          '" title="' +
          label +
          '" data-pick="' +
          i +
          '" aria-pressed="' +
          (spec[key] === i) +
          '">' +
          el +
          '</button>'
        )
      })
      .join('')
  }
  function render() {
    const diy = mode === 'diy'
    root.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode))
    q('.avStyle').hidden = !diy
    q('.avPhoto').hidden = diy
    q('.avMix').hidden = !diy
    q('.avZoom').hidden = !image
    if (diy) {
      preview.innerHTML = face(spec)
      root.querySelectorAll('[data-part]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.part === key))
      choices()
    } else {
      if (image) {
        preview.replaceChildren(canvas)
        draw()
      } else if (photo) preview.innerHTML = portrait({ photo })
      else
        preview.innerHTML =
          '<button type="button" class="avChoose" aria-label="选择照片">' + I('Camera', 42) + '</button>'
      q('.avHelp').textContent = image
        ? '拖动照片调整位置，滑动调节大小。'
        : photo
          ? '可重新选一张照片进行裁切。'
          : '支持 JPG、PNG 和 WebP，最大 10 MB。'
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    q('.avError').textContent = ''
    if (b.dataset.mode) mode = b.dataset.mode
    else if (b.dataset.part) key = b.dataset.part
    else if (b.hasAttribute('data-pick')) {
      spec[key] = +b.dataset.pick
      if (key === 'hair' && [0, 4, 5].includes(spec.accessory)) spec.accessory = 1
      if (key === 'expression' && [0, 3, 7].includes(spec.accessory)) spec.accessory = 1
    } else if (b.matches('.avMix')) {
      for (const k of keys) spec[k] = Math.floor(Math.random() * options[k].length)
    } else if (b.matches('.avReset')) {
      seq++
      loading = false
      image?.close()
      image = null
      spec = styleOnly(original)
      photo = original?.photo || ''
      mode = photo ? 'photo' : 'diy'
    } else if (b.matches('.avChoose,.avUpload')) {
      picker.click()
      return
    }
    render()
  })
  picker.onchange = async () => {
    const f = picker.files[0]
    if (!f) return
    picker.value = ''
    const token = ++seq
    loading = true
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 10 * 1024 * 1024) throw Error()
      const img = await createImageBitmap(f)
      if (seq !== token || !root.isConnected) {
        img.close()
        return
      }
      image?.close()
      image = img
      zoom = 1
      offX = offY = 0
      slider.value = 1
      render()
    } catch {
      if (token === seq) q('.avError').textContent = '无法读取，请选择 10 MB 内的 JPG、PNG 或 WebP 照片。'
    } finally {
      if (seq === token) loading = false
    }
  }
  slider.oninput = () => {
    if (image) {
      const z = +slider.value
      offX *= z / zoom
      offY *= z / zoom
      zoom = z
      draw()
    }
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, offX, offY }
  }
  canvas.onpointermove = (e) => {
    if (!image || e.pointerId !== drag?.id) return
    const factor = 180 / canvas.getBoundingClientRect().width
    offX = drag.offX + (e.clientX - drag.x) * factor
    offY = drag.offY + (e.clientY - drag.y) * factor
    draw()
  }
  canvas.onlostpointercapture = () => {
    drag = null
  }
  render()
  return {
    close() {
      seq++
      image?.close()
      image = null
    },
    value() {
      if (mode === 'diy') return spec
      if (loading) throw Error('正在读取照片，请稍候。')
      if (image) {
        for (const quality of [0.85, 0.72, 0.57, 0.39]) {
          photo = canvas.toDataURL('image/jpeg', quality)
          if (safePhoto(photo)) break
        }
      }
      if (!safePhoto(photo)) throw Error('请先选择一张照片，或切换到「捏个头像」。')
      return { ...spec, photo }
    },
  }
}
