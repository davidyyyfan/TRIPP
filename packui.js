import { packTrip, unpackTrip, mergePortable } from './portable.js'

export function packUI({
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
}) {
  const el = (id) => document.getElementById(id)
  const button = (id, icon, label, style = 'plain') =>
    '<button type="button" id="' + id + '" class="btn ' + style + '">' + I(icon) + label + '</button>'
  const card = (d, version) =>
    '<section class="shareBox"><h3>' +
    h(d.title) +
    '</h3><p class="tip">' +
    h(d.destination) +
    ' · ' +
    h(d.start) +
    ' 至 ' +
    h(d.end) +
    '</p><small>基于第 ' +
    version +
    ' 版 · ' +
    d.items.length +
    ' 个地点 · ' +
    d.bookings.length +
    ' 项预订 · ' +
    d.expenses.length +
    ' 笔费用 · ' +
    d.checks.length +
    ' 项清单 · ' +
    d.notes.length +
    ' 篇旅记</small></section>'
  const instructions =
    '旅伴打开链接或点「头像 → 导入行程」选择文件，另存后即可编辑。改好后点「邀请同行 → 发送行程副本」发回。'
  const copyLabel = '副本不会实时同步。'
  async function share(t) {
    const { fragment, json } = await packTrip(t, t.packOrigin)
    const offline = location.protocol === 'file:'
    const link = offline
      ? fragment
      : location.origin + location.pathname + (location.protocol === 'https:' ? '?xj=2' : '') + fragment
    const long = link.length > 2000
    const label = offline ? '副本码' : '副本链接'
    const fileName = t.data.title.slice(0, 55).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_') + '-行迹协作副本.json'
    const blob = new Blob([json], { type: 'application/json' })
    let file
    try {
      const f = new File([blob], fileName, { type: blob.type })
      if (navigator.share && navigator.canShare?.({ files: [f] })) file = f
    } catch {}
    const row =
      '<div class="row"><input id="packLink" aria-label="' +
      label +
      '" style="min-width:0;flex:1" readonly>' +
      button('packCopy', 'Copy', '复制' + label, long ? 'small' : 'small primary') +
      '</div>'
    const tools =
      '<div class="stack">' +
      (file ? button('packSend', 'Upload', '分享 JSON 文件', long ? 'primary' : 'plain') : '') +
      button('packDownload', 'Download', '下载协作副本（JSON）', long && !file ? 'primary' : 'plain') +
      '</div>'
    modal(
      t.packOrigin ? '发回行程副本' : '发送行程副本',
      card(t.data, t.packOrigin?.version || t.version) +
        '<p>' +
        copyLabel +
        (t.packOrigin
          ? '请把修改后的副本发给原发起人，由对方确认是否采用。'
          : offline
            ? '把文件发给旅伴。对方打开同一版行迹，点「头像 → 导入行程」选择文件。'
            : instructions) +
        '</p>' +
        (long ? '<small>这份行程的链接较长，聊天软件可能截断，建议发送 JSON 文件。</small>' : '') +
        (long ? tools + row : row + tools) +
        '<small id="packFeedback" role="status" hidden></small>' +
        '<small>副本包含所有行程文字、坐标、预订号和费用，不含本机附件。任何拿到副本的人都可以阅读和转发，请只发给可信旅伴。</small>',
    )
    const input = el('packLink'),
      feedback = el('packFeedback')
    input.value = link
    function say(text) {
      feedback.textContent = text
      feedback.hidden = false
    }
    input.onclick = () => input.select()
    el('packCopy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(link)
        say(label + '已复制。' + (offline ? '旅伴可以在行迹的副本导入框粘贴。' : '可直接发给旅伴。'))
      } catch {
        input.focus()
        input.select()
        input.setSelectionRange(0, link.length)
        say('已选中' + label + '，请长按复制，或直接下载 JSON 文件。')
      }
    }
    el('packDownload').onclick = () => {
      saveFile(fileName, blob)
      say('请从下载目录把 JSON 文件发给旅伴。若无法下载，请在系统浏览器打开行迹。')
    }
    if (file)
      el('packSend').onclick = async () => {
        try {
          await navigator.share({ files: [file] })
        } catch (e) {
          if (e.name !== 'AbortError') say('无法调用系统分享，请下载 JSON 文件后发送。')
        }
      }
  }

  async function receive(text) {
    const received = await unpackTrip(text)
    const { id, version, data } = received
    const found = await getTrip(id)
    let reason = ''
    if (found) {
      try {
        mergePortable(found, received)
      } catch (e) {
        reason = e.message
      }
    }
    const mayReplace = found && !reason
    // Saving another copy is always the default, even when this is the original browser.
    // Replacing requires a separate confirmation and a fresh read with a write lock.
    const saveCopy = () => create(data, [], { id, version })
    const summary = card(data, version)
    const preview = () => {
      modal(
        '收到行程副本',
        summary +
          '<p>' +
          copyLabel +
          '另存后可独立编辑，保留原行程。改好后点「邀请同行 → 发送行程副本」发回。</p>' +
          (reason ? '<p class="tip">' + h(reason) + '</p>' : '') +
          (mayReplace
            ? '<div class="stack"><small>本机有对应的第 ' +
              version +
              ' 版「' +
              h(found.data.title) +
              '」。如需采用旅伴的修改，可先查看替换说明。</small>' +
              button('packReplace', 'RefreshCw', '替换原行程…') +
              '</div>'
            : '') +
          '<small>请核对副本来源，仅接受可信旅伴发来的内容。</small>',
        '另存副本',
        saveCopy,
      )
      if (mayReplace) el('packReplace').onclick = confirmReplacement
    }
    function confirmReplacement() {
      modal(
        '确认替换原行程',
        summary +
          '<p>将用这份副本完整替换本机的「' +
          h(found.data.title) +
          '」，包括每日安排、预订、费用、分账成员、清单和旅记。副本里删掉的内容也会消失。本机附件将保留。</p>' +
          '<p class="tip">如需对照两个版本，建议返回并选择「另存副本」。</p>' +
          button('packBack', 'ChevronLeft', '返回查看副本'),
        '确认替换',
        async () => {
          const current = await getTrip(id)
          let merged
          try {
            merged = mergePortable(current, received)
          } catch {
            return receive(text)
          }
          const record = log(current, merged, publicProfile(), '采用了旅伴发回的副本')
          await storeTrip(record, current.version)
          notifier?.postMessage(id)
          close()
          go('trip/' + id)
          notice('已采用旅伴的修改')
        },
      )
      el('packBack').onclick = preview
    }
    preview()
  }
  function importPack() {
    modal(
      '导入行程副本',
      '<label class="field"><span>选择旅伴发来的 JSON 文件</span><input type="file" id="packUpload" name="packFile" accept=".json,application/json"></label>' +
        '<label class="field"><span>或粘贴副本链接 / 副本码</span><textarea id="packInput" name="packText" rows="3" autocapitalize="off" spellcheck="false" placeholder="https://…/#pack/…"></textarea></label>' +
        '<small>先预览再保存。实时协作邀请码请在「加入协作」中使用。</small>',
      '预览副本',
      async (o) => {
        const file = o.packFile
        if (file?.name) {
          if (o.packText) throw Error('请选择文件或粘贴链接其中一种。')
          if (!file.size || file.size > 1700000) throw Error('文件为空或过大，请确认选择了行迹协作副本。')
          return receive(await file.text())
        }
        if (!o.packText) throw Error('请选择 JSON 文件或粘贴副本链接。')
        return receive(o.packText)
      },
    )
  }
  return { share, receive, importPack }
}
