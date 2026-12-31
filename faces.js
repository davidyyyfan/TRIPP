// The wire format is just seven palette indexes. All artwork is local.
const choices = (names) => names.map((label) => ({ label }))
const palette = (entries) => entries.map(([label, color]) => ({ label, color }))
export const options = {
  hair: choices(['蓬松短发', '齐刘海', '长卷发', '双丸子', '小卷毛', '高马尾', '寸头', '双麻花']),
  skin: palette([
    ['蜜桃', '#ffc18f'],
    ['瓷白', '#ffe3cb'],
    ['暖杏', '#f4ab72'],
    ['琥珀', '#d38b55'],
    ['栗棕', '#a86241'],
    ['可可', '#73402e'],
  ]),
  hairColor: palette([
    ['黑茶', '#2b2632'],
    ['栗色', '#613d36'],
    ['赤陶', '#b54526'],
    ['蜂蜜金', '#ffbe50'],
    ['银灰', '#e4e8f6'],
    ['樱粉', '#f874ac'],
    ['葡萄紫', '#8654cd'],
    ['海蓝', '#3169af'],
  ]),
  expression: choices(['大笑', '眨眼', '笑眯眯', '微笑', '飞吻', '惊喜']),
  accessory: choices(['酷游套装', '不佩戴', '圆框眼镜', '爱心眼镜', '针织帽', '棒球帽', '耳机', '墨镜']),
  outfit: palette([
    ['柠檬黄', '#fff300'],
    ['火龙果', '#ff5a90'],
    ['珊瑚橙', '#ff6a38'],
    ['天蓝', '#49ccff'],
    ['蓝莓', '#5360ef'],
    ['薄荷绿', '#4ce2ab'],
    ['奶白', '#fff9ed'],
    ['炭灰', '#494253'],
  ]),
  bg: palette([
    ['薰衣草', '#b8a3ff'],
    ['明黄', '#ffef2e'],
    ['蜜瓜', '#ffb477'],
    ['樱花', '#ffbcd6'],
    ['晴空', '#93ddff'],
    ['新叶', '#a3ef9b'],
    ['薄荷', '#73efdc'],
    ['云灰', '#e3eaf2'],
    ['正蓝', '#477bff'],
    ['玫红', '#ff6793'],
  ]),
}
const ink = '#1c1721'
const path = (d, fill = 'none', w = 2.5) => `<path d="${d}" fill="${fill}" stroke-width="${w}"/>`
const dot = (x, y, r, fill, rx = r, w = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${r}" fill="${fill}" stroke-width="${w}"/>`
const lit = (d) => `<g opacity=".24" stroke="#fff">${path(d, 'none', 2.8)}</g>`
const shade = (d) => `<g opacity=".16">${path(d, '#652139', 0)}</g>`
const mirror = (s) => s + `<g transform="translate(100 0) scale(-1 1)">${s}</g>`

function hairShape(n, color, hat) {
  const lock = (d) => path(d, color)
  let back = lock('M20 51Q10 11 50 11Q88 11 80 51Z'),
    front = ''
  switch (n) {
    case 0:
      front =
        lock(
          'M21 52Q13 42 16 29L12 31Q15 18 33 16L29 11Q43 6 53 11Q65 4 76 12L72 16Q88 22 79 51L74 47L70 33Q60 40 47 37L51 30Q40 37 28 35L25 49Z',
        ) + lit('M23 28Q31 22 40 22M52 19Q58 16 65 17')
      break
    case 1:
      back = lock('M14 77Q11 54 15 33Q20 8 49 8Q80 8 85 34L88 75Q72 81 50 80Q29 82 14 77Z')
      front =
        lock('M25 71L15 73Q8 7 50 8Q91 8 85 73L75 71L72 37L61 37L58 30L58 37L41 37L38 29L36 37L28 37Z') +
        lit('M27 25L26 30M35 22L34 25M63 21L65 26M71 23L73 27')
      break
    case 2:
      back =
        lock('M13 37Q17 8 50 10Q84 6 87 42Q94 54 87 66Q97 84 78 95H22Q4 88 12 67Q4 59 13 37Z') +
        mirror(lit('M14 55Q15 50 18 48M14 76L15 73'))
      front =
        lock('M20 47Q8 26 26 13Q36 6 50 12Q67 5 79 20Q88 30 80 48Q56 41 51 26Q41 43 20 47Z') +
        lit('M23 32Q27 20 39 18M64 18Q71 20 76 28')
      break
    case 3:
      back += mirror(
        lock('M33 14C17 -4 -1 17 10 30Q17 40 31 30Z') +
          lit('M13 20Q15 14 21 14') +
          path('M16 34L26 16', '#ffc3cf', 3),
      )
      front =
        lock('M21 52Q11 31 26 17Q49 -2 74 16Q89 31 79 51L73 41L72 33Q64 37 54 31L48 38L46 30Q36 37 28 34L26 45Z') +
        lit('M26 27Q31 19 41 19M58 18L63 19')
      break
    case 4:
      front =
        lock(
          'M21 53Q9 54 12 42Q3 37 13 28Q9 18 21 18Q22 7 34 11Q43 0 52 10Q65 2 71 14Q83 11 84 24Q98 32 88 41Q95 50 79 54L73 39Q65 44 61 36Q50 43 43 35Q38 43 29 39Z',
        ) + lit('M22 28Q24 22 29 23M36 20Q39 16 43 18M63 21Q68 18 71 24')
      break
    case 5:
      back +=
        lock('M60 20C69 -1 92 15 89 34Q86 50 97 53Q93 61 84 60Q88 66 92 67C75 79 68 53 73 36Z') +
        lit('M80 22L82 26')
      front =
        lock('M20 51Q11 34 21 19Q42 -1 65 13Q87 21 79 51L74 42Q65 36 61 27Q46 40 27 39L25 51L20 58Z') +
        lit('M25 30Q32 19 46 18M54 18L57 18')
      break
    case 6:
      front =
        lock('M21 51Q16 14 50 14Q84 14 79 51L74 45L70 34L66 32Q50 35 34 32L30 34L26 45Z') +
        lit('M32 25L34 23M41 22L42 20M63 23L65 25')
      break
    case 7:
      back += mirror(
        lock('M22 48Q8 54 17 66Q7 70 15 78Q8 84 17 91L14 98L28 94L23 91Q32 84 26 78Q35 68 26 64L33 51Z') +
          path('M17 66Q25 65 28 74M15 78Q23 78 26 86') +
          path('M16 90L24 89L24 93L17 94Z', '#fc83b8', 1.7),
      )
      front =
        lock('M21 51Q7 10 49 10Q91 10 79 51Q63 43 49 26Q39 42 21 51Z') + lit('M26 31Q30 24 38 21M64 23L69 28')
      break
  }
  if (hat)
    front =
      lock('M20 51L15 31Q20 14 47 16Q82 12 84 36L79 51L73 44L71 33L51 26L28 37L26 46Z') +
      (n === 1 ? lock('M15 30L14 71L24 72L27 35Z') + lock('M85 29L86 71L76 72L73 35Z') : '')
  return { back, front }
}
function expression(n) {
  const brow = mirror(path('M30 44Q35 41 42 43', 'none', 2.4))
  const eye = dot(37, 52.2, 6.2, ink, 4.65) + dot(38, 50, 1.6, 'white')
  const arc = path('M31 54Q36 45 42 54', 'none', 3.4)
  const eyes =
    n === 2
      ? mirror(arc)
      : n === 1 || n === 4
        ? eye + `<g transform="translate(100 0) scale(-1 1)">${arc}</g>`
        : mirror(eye)
  const mouths = [
    path('M38 64Q50 68 62 64Q60 75 50 75Q40 75 38 64Z', '#fff', 2.35),
    path('M40 63Q50 68 61 63Q61 70 51 71Q42 71 40 63Z', ink, 2.2) +
      path('M47 70Q53 66 59 68Q57 79 50 75Z', '#ff7990', 2.1),
    path('M39 65Q50 67 61 65Q59 76 50 76Q41 76 39 65Z', ink, 2) +
      path('M44 72Q50 67 56 72Q51 77 44 72Z', '#ff778d', 0),
    path('M42 67Q51 74 59 66', 'none', 3),
    path('M47 65Q57 64 52 69Q56 73 47 73', 'none', 2.6) +
      path('M79 62C76 51 88 52 86 59C93 53 98 65 80 70Z', '#ff507f', 1.9),
    dot(50, 69.6, 5.5, ink, 4.8) + dot(50, 72.5, 1.5, '#ff93a8', 2.7),
  ]
  return brow + eyes + path('M49 55Q45 60 50 60', 'none', 1.9) + mouths[n]
}
function headwear(n) {
  if (n === 0 || n === 5)
    return `<g transform="rotate(-6 50 32)">${
      dot(48, 7, 3, '#ffb817', 5, 2.4) +
      path('M16 39Q13 5 49 7Q78 5 82 33Q51 27 16 39Z', '#fff300') +
      shade('M17 38Q13 11 46 8Q27 15 31 34Z') +
      path('M56 8Q67 15 67 27', 'none', 1.65) +
      path('M19 36Q42 23 80 28L90 35Q91 39 81 37Q51 30 19 40Z', '#ffcf16') +
      path('M45 13L47 18L52 19L47 21L45 26L42 21L37 19L42 17Z', 'white', 1.75)
    }</g>`
  if (n === 4)
    return (
      dot(50, 7, 6, '#ff875d', 7, 2.3) +
      path('M16 39Q11 10 51 9Q86 10 84 40Z', '#ff744d') +
      path('M14 39Q9 29 17 27Q45 21 83 27Q90 28 86 40Q51 35 14 39Z', '#ff945d') +
      path('M27 27L27 36M34 26L34 35M67 26L68 35M74 27L75 36', 'none', 1.7) +
      path('M44 25H56V34H44Z', '#fffac5', 1.8)
    )
  if (n === 6)
    return (
      path('M13 50Q10 7 50 7Q90 7 87 50H81Q80 14 50 14Q20 14 19 50Z', '#fff') +
      mirror(
        path('M23 42C4 39 3 68 20 68Q25 68 25 62V47Z', '#5345ff') +
          path('M19 46Q12 57 19 64', 'none', 1.9) +
          dot(13, 52, 3, '#bcaffb', 1.5),
      )
    )
  return ''
}
function glasses(n) {
  if (n === 0 || n === 7)
    return (
      path('M22 48L28 49M44 49Q50 46 56 49M72 49L78 48') +
      mirror(
        path('M26 47Q36 44 46 47Q46 60 36 60Q27 60 26 47Z', '#272538', 2.7) +
          path('M30 49L37 48L31 55Z', '#6e6a94', 0) +
          path('M38 48L40 48L32 57Z', '#d6e2ff', 0),
      )
    )
  if (n === 2)
    return (
      path('M24 49L28 50M45 51Q50 48 55 51M72 50L76 49', 'none', 2.3) + mirror(dot(36.5, 52, 9, 'none', 9.8, 2.5))
    )
  if (n === 3)
    return (
      path('M23 47L28 48M44 50Q50 47 56 50M72 48L77 47', 'none', 2) +
      mirror(path('M36 61C17 49 29 39 36 47C43 39 55 49 36 61Z', '#ff5385', 2.25) + lit('M30 50L32 48'))
    )
  return ''
}
export function face(spec = {}) {
  const pick = (key) => {
    const i = Object.hasOwn(spec ?? {}, key) ? spec[key] : 0
    return Number.isInteger(i) && i >= 0 && i < options[key].length ? i : 0
  }
  const color = (key) => options[key][pick(key)].color
  const a = pick('accessory'),
    skin = color('skin'),
    outfit = color('outfit')
  const { back, front } = hairShape(pick('hair'), color('hairColor'), [0, 4, 5].includes(a))
  const body =
    path('M12 106Q13 83 40 80H60Q86 83 88 106Z', outfit) +
    path('M41 73V82Q50 95 59 82V73Z', skin) +
    shade('M41 78L57 78L57 83Q50 89 41 82Z') +
    mirror(path('M24 87Q28 83 33 83L41 103H31Z', ink, 1.9) + lit('M31 86L34 94'))
  const ears = mirror(path('M24 51C10 40 10 69 26 63Z', skin) + path('M18 54L21 57', 'none', 1.8))
  const head =
    path('M22 43Q22 20 50 20Q78 20 78 43V56C78 72 62 82 50 82S22 72 22 56Z', skin) +
    shade('M24 45Q26 33 45 30L67 33L72 38Q60 38 54 35Q43 43 29 40Q24 70 43 79Q24 75 23 56Z') +
    `<g opacity=".58">${mirror(dot(30.8, 61.8, 3, '#ff7983', 5.2))}</g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${color('bg')}"/><g stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${back + body + ears + head + front + expression(pick('expression')) + headwear(a) + glasses(a)}</g></svg>`
}
