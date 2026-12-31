export const themes = {
  hero: '海湾',
  kyoto: '京都',
  dali: '大理',
  chengdu: '成都',
  island: '海岛',
  mountain: '雪山',
}
export function iso(d) {
  return new Date(d).toISOString().slice(0, 10)
}
export const today = () => iso(Date.now() - new Date().getTimezoneOffset() * 60000)
export const addDay = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * 86400000)
export const duration = (d) => Math.round((Date.parse(d.end) - Date.parse(d.start)) / 86400000) + 1
export const uid = () => crypto.randomUUID()
export const plans = [
  {
    title: '京都 · 古都漫游',
    destination: '日本 京都',
    cover: 'kyoto',
    budget: 5200,
    desc: '沿石板路走进祇园，去岚山听竹林的风。',
    daily: [
      [
        [
          '09:00',
          '清水寺',
          '京都市东山区清水 1-294',
          34.99486,
          135.78505,
          '景点',
          '早些到达，从清水舞台俯瞰京都。',
        ],
        [
          '11:30',
          '二年坂与三年坂',
          '东山区清水',
          34.99773,
          135.78095,
          '漫步',
          '顺着石板路往下走，找一家茶屋休息。',
        ],
        ['15:00', '八坂神社', '东山区祇园町北侧 625', 35.00366, 135.77855, '景点'],
        ['17:30', '花见小路', '东山区祇园町', 35.00317, 135.77493, '美食', '日落前散步，留意部分私巷限制拍摄。'],
      ],
      [
        ['08:00', '岚山竹林', '右京区嵯峨小仓山田渊山町', 35.01705, 135.67141, '漫步'],
        ['10:00', '天龙寺', '右京区嵯峨天龙寺芒之马场町 68', 35.01584, 135.67383, '景点'],
        ['12:30', '渡月桥', '岚山', 35.01298, 135.67773, '漫步'],
        ['16:00', '金阁寺', '北区金阁寺町 1', 35.03937, 135.72924, '景点'],
      ],
      [
        ['08:30', '伏见稻荷大社', '伏见区深草薮之内町 68', 34.96714, 135.77267, '景点'],
        ['12:30', '锦市场', '中京区锦小路通', 35.00501, 135.76482, '美食'],
        ['15:00', '鸭川三条大桥', '三条大桥', 35.00911, 135.77171, '漫步'],
      ],
    ],
  },
  {
    title: '大理 · 环洱海慢行',
    destination: '中国 云南',
    cover: 'dali',
    budget: 3200,
    desc: '穿过白族古镇，在湖边等一场日落。',
    daily: [
      [
        ['10:00', '大理古城南门', '云南省大理市一塔路', 25.6902, 100.1617, '漫步'],
        ['13:00', '人民路', '大理古城', 25.695, 100.165, '美食'],
        ['16:00', '崇圣寺三塔', '三塔路', 25.7087, 100.1459, '景点'],
      ],
      [
        ['09:00', '龙龛码头', '洱海生态廊道', 25.6804, 100.2084, '景点'],
        ['12:00', '才村码头', '大理市才村', 25.7105, 100.194, '漫步'],
        ['16:00', '磻溪村', '环海西路', 25.7703, 100.1433, '漫步'],
      ],
      [
        ['09:30', '喜洲古镇', '喜洲镇四方街', 25.8529, 100.1319, '漫步'],
        ['12:00', '海舌生态公园', '喜洲镇金河村', 25.884, 100.144, '景点'],
        ['17:00', '双廊古镇', '双廊镇', 25.9123, 100.1914, '住宿'],
      ],
      [
        ['10:00', '南诏风情岛', '洱海东北部', 25.8996, 100.1897, '景点'],
        ['14:30', '小普陀', '挖色镇', 25.8037, 100.2334, '景点'],
        ['17:00', '洱海公园', '大理下关', 25.6061, 100.2523, '漫步'],
      ],
    ],
  },
  {
    title: '成都 · 烟火与茶香',
    destination: '中国 四川',
    cover: 'chengdu',
    budget: 1800,
    desc: '清晨看熊猫，午后喝盖碗茶，夜里尝川味。',
    daily: [
      [
        [
          '08:00',
          '成都大熊猫繁育研究基地',
          '成华区熊猫大道 1375 号',
          30.7371,
          104.1413,
          '景点',
          '提前查看预约要求。',
        ],
        ['13:00', '文殊院', '青羊区文殊院街 66 号', 30.6762, 104.0717, '景点'],
        ['16:00', '人民公园鹤鸣茶社', '青羊区祠堂街', 30.659, 104.0548, '美食'],
        ['19:00', '奎星楼街', '青羊区', 30.669, 104.0505, '美食'],
      ],
      [
        ['09:00', '杜甫草堂', '青羊区青华路 37 号', 30.6614, 104.024, '景点'],
        ['12:00', '武侯祠', '武侯祠大街 231 号', 30.6453, 104.0464, '景点'],
        ['15:00', '锦里古街', '武侯祠大街', 30.646, 104.0495, '漫步'],
        ['18:00', '安顺廊桥', '锦江区滨江东路', 30.6441, 104.0832, '景点'],
      ],
    ],
  },
]
export const lists = {
  证件: ['身份证 / 护照', '车票与预订凭证', '银行卡'],
  电子: ['充电器', '移动电源', '耳机'],
  衣物: ['换洗衣物', '舒适的鞋', '轻便外套'],
  日用: ['洗漱用品', '防晒霜', '雨伞', '常用药品'],
}
export function checklist() {
  return Object.entries(lists).flatMap(([group, names]) =>
    names.map((title) => ({ id: uid(), group, title, done: false, who: '' })),
  )
}
export function makeTrip(t, start = addDay(today(), 14)) {
  const items = t.daily.flatMap((day, i) =>
    day.map(([time, title, address, lat, lng, kind, note]) => ({
      id: uid(),
      day: i,
      time,
      title,
      address,
      lat,
      lng,
      kind,
      note: note || '',
    })),
  )
  return {
    title: t.title,
    destination: t.destination,
    start,
    end: addDay(start, t.daily.length - 1),
    cover: t.cover,
    currency: 'CNY',
    budget: t.budget,
    people: ['我', '旅伴'],
    items,
    checks: checklist(),
    expenses: [],
    bookings: [],
    notes: [],
  }
}
export function settle(d) {
  const balance = new Map(d.people.map((n) => [n, 0]))
  let total = 0
  for (const e of d.expenses) {
    const cents = Math.round(e.amount * 100),
      names = e.split
    total += cents
    balance.set(e.payer, (balance.get(e.payer) || 0) + cents)
    names.forEach((n, i) =>
      balance.set(
        n,
        (balance.get(n) || 0) - Math.floor(cents / names.length) - (i < cents % names.length ? 1 : 0),
      ),
    )
  }
  const list = Array.from(balance, ([name, amount]) => ({ name, amount })),
    debt = list.filter((x) => x.amount < 0),
    credit = list.filter((x) => x.amount > 0),
    transfers = []
  for (const a of debt)
    for (const b of credit) {
      const x = Math.min(-a.amount, b.amount)
      if (x > 0) {
        transfers.push({ from: a.name, to: b.name, amount: x / 100 })
        a.amount += x
        b.amount -= x
      }
    }
  return { total: total / 100, balance, transfers }
}
