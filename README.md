# 行迹 · 旅行计划与同行协作

用 Chrome 或 Edge 打开根目录的 `index.html` 即可试用。网页已包含界面、内置图片、机场数据、头像编辑器、导入导出和在线协作代码。日常使用无需安装 Node.js、配置密钥或购买服务器。外部地图、搜索、天气、汇率和协作需要联网，适合个人与小组的非商业旅行规划。

## 用 GitHub Desktop 发布网站

1. 使用已准备好的 `Xingji-Travel` 文件夹。如果拿到的是完整 ZIP，先全部解压，保留隐藏的 `.git` 文件夹。选中能直接看到 `index.html` 和这份 README 的那一层。
2. 登录 GitHub Desktop，选择 **File → Add local repository → Choose…**，选择该文件夹并点 **Add repository**。也可直接把文件夹拖进 GitHub Desktop。已包含首次提交，看到 **No local changes** 属于正常情况。[添加本地仓库](https://docs.github.com/en/desktop/adding-and-cloning-repositories/adding-a-repository-from-your-local-computer-to-github-desktop)
3. 点 **Publish repository**，选择你的账号以及尚未使用的仓库名，如 `Xingji-Travel`。使用 GitHub Free 并愿意公开全部源码时，取消勾选 **Keep this code private**，再点 **Publish repository**。[发布仓库](https://docs.github.com/en/desktop/adding-and-cloning-repositories/adding-an-existing-project-to-github-using-github-desktop)
4. 打开 GitHub 网页上的新仓库，进入 **Settings → Pages**。在 **Build and deployment** 下选择 **Deploy from a branch → main → /(root) → Save**。这一步让 GitHub 发布网站，首次上传仓库后需要单独设置。[配置 Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
5. 发布完成后，从 **Settings → Pages → Visit site** 打开正式网址，通常为 `https://用户名.github.io/Xingji-Travel/`。看到行迹的地图就可以开始建行程。若显示 404，请检查 Pages 选中的分支、目录和 Actions 中部署记录的结果。

**更新已有仓库**　如果已有同名远程仓库，在 GitHub Desktop 中打开它的本地副本，先拉取最新版本并保留原文件备份。只需将新版 `index.html` 复制至该仓库的 Pages 发布目录，再提交并推送。不要复制新包中的 `.git` 覆盖旧仓库。

**隐私**　仓库公开后，项目源码和内置素材人人可见。请把个人备份、票据、照片、邀请码和证件文件放在仓库外。应用将你的行程保存在使用时的浏览器中。若已在本地文件里建好行程，请先导出完整备份，再到正式网址导入。

## 设置我的头像

点地图右上角的圆头像，选择 **头像 DIY**。可设置昵称，搭配发型、发色、肤色、表情、配饰、衣服和背景，也可以随机搭配。切换到「照片头像」后选择 JPG、PNG 或 WebP 照片，拖动定位并用滑杆缩放，最后点「保存」。

每个浏览器在同一个应用地址保存一份个人设置。在线成员都能改自己的头像，包括只读访客。点击行程里的在线头像可以查看成员及权限。协作时会共享昵称和头像，照片仅传递裁切后的缩略图。旅记保留作者当时的昵称和卡通造型，成员离线后其他人看到的是卡通头像。修改昵称不会更改已有分账名单。

## 地图和行程怎么用

- 初次进入可以直接浏览京都、大理或成都的路线。圆形封面可切换目的地。已有个人行程时，首页优先显示最近更新的一条，点击「我的旅行」可切换。
- 手机点击或上下拖动白色卡片顶部的短横线，展开当天所有地点，或收起卡片查看大地图。点右上角头像可到收藏、导入和协作入口。行程标题旁的三个点可导入轨迹或备份。
- 地图顶部直接搜索地名，或在地图上长按约半秒。点心形按钮先收藏，创建自己的行程后可点「加入第几天」。地图和清单上的站点可以互相定位。蓝色导航箭头会请求浏览器允许定位，拒绝后仍可正常规划。
- 切换日期后可分别查看各天的路线和天气。天气按钮显示当天最高气温，点击可查看具体地点的预报。灵感路线按今天起算，创建后改用你的出发日期。
- 在自己的行程中，底部切换行程、预订、旅费、清单和旅记。桌面可以拖动站点，手机可用上下箭头换顺序。编辑时能改日期、时间和备注。
- 单击「路线」，选择驾车、步行或骑行，再点「计算路线」。完成后站点间会显示分段距离和用时。
- 第一次从旧版更新，请用之前的浏览器和同一地址打开。应用沿用相同的浏览器本机数据库。新收藏保存在当前浏览器，不随单条行程的 JSON 导出。

## 新建与记账

- 新建行程，填写日期和同行人。也可以打开一条模板，点击「使用这条路线」，再修改。模板里的时间和预算仅供参考。
- 点「添加地点」搜索城市或地标。中文可以试“西湖”，英文可以试“Eiffel Tower”。选中后核对名称和地图坐标。搜不到店铺时可手工输入，或展开地图选点。坐标基准是 WGS84。
- 至少有两个带坐标的地点后，可在地图下选驾车、步行、骑行并点「计算路线」。虚线只是顺序。道路结果出来后可以展开逐段查看，导出轨迹。公共服务不含实时路况，每次最多 25 个站点。单日调整顺序会重新分配原时间段，记得核对预约。
- 天气默认跟随当前日期和当天首个有坐标的地点。超过预报范围时，可以查看标注日期的历史天气。历史资料不代表未来天气。
- 在预订里手动记录已经购买的订单。选择航班可查机场、时区、两地直线距离。填好两地当地日期及时间后可计算飞行时长。跨日航班请填结束日期。应用不出售机票，不查询实时航班动态，也不会修改真实订单。
- 「旅费」支持设置付款人、选择分摊人、冻结参考汇率、手动填入兑换汇率。采用最小两位小数记账，分摊到分，结算建议不会发起转账。

## 协作与隐私

在自己的行程里选择 **邀请同行 → 开启协作**。发起人将编辑或只读链接发给可信旅伴。网页链接直接用浏览器打开。本机文件模式下，把同一版本的 HTML 文件也发给旅伴，旅伴打开文件后点击头像，选择「加入协作」粘贴邀请码。

- 使用浏览器之间的 WebRTC 数据通道。发起人和旅伴都要保持在线，发起人刷新、关闭或离开行程后，需重新邀请。移动浏览器进入后台可能断线。不同网络或防火墙可能阻止直连，失败时可换网络或发送 JSON 副本。
- 任何持有邀请的人都可查看行程中的文字、坐标、预订号、旅记和账单，可保存副本。附件只留在发起人本机。撤销链接会断开当前对应连接，无法收回已经另存的副本。多人同时修改时如提示版本冲突，请关闭编辑框并在最新数据上重填。
- 使用 PeerJS 公共信令服务和 STUN 协助连接，浏览器之间可能了解对方网络地址。搜索服务接收搜索词，地图服务接收浏览区域，路线服务接收途经点坐标，天气服务接收近似坐标，汇率服务接收货币代码。外部服务受网络连通性和使用限制影响。

## 保存、恢复和迁移

行程和附件写入浏览器 IndexedDB。网址、浏览器、设备或文件路径变化后，原数据可能不可见。隐私窗口关闭、浏览器清理站点数据或设备存储空间不足可能使数据丢失。请定期备份。

- 在行程右上角选择 **… → 完整备份**，保存带附件的 JSON。在新设备或 GitHub Pages 点右上角头像再选 **导入行程**。导入总会创建副本，原文件不会自动同步。完整备份包含私人内容，请妥善保管。
- 普通 JSON、复制行程不含附件。预订与旅记可附图片或 PDF，每个附件最多 10 MB。完整备份建议控制在 110 MB 附件以内。日历 ICS、费用 CSV 和路线 GPX 可单独导出。也可导入 GPX 或 KML，预览后添加到指定日期，长轨迹保留最多 25 个代表点。
- 这是独立实现的网页应用，和原 TREK 服务端没有共享数据库。没有后台账号系统、服务器端持续同步、AI 规划或原生客户端。

## 修改和重新生成

使用 Node.js 22 或更新版本。在源代码目录执行 `npm ci` 和 `npm run build`，会重新生成根目录的 `index.html`。应用源代码在 `app.js` 等模块中，样式与图片均可替换，`shell.html` 是构建模板。源码包已带有生成结果，可直接使用。

## 数据和开源组件

- [OurAirports](https://ourairports.com/data/) 机场基础数据来自 [TREK 上游数据文件](https://github.com/liketrek/TREK/blob/main/server/assets/airports.json) 的本地快照，包含 5,344 条记录。参见 [上游数据说明](https://github.com/liketrek/TREK/blob/main/NOTICE.md)。时区由浏览器的 Intl 数据解析。
- 地图与道路基于 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)、[OpenMapTiles](https://openmaptiles.org/)、[OpenFreeMap](https://openfreemap.org/) 及 [OSRM / FOSSGIS](https://routing.openstreetmap.de/about.html)。公共路线服务仅适合低频使用。地点检索使用 Wikipedia、Open-Meteo 和 Photon。
- [Open-Meteo](https://open-meteo.com/en/terms) 提供天气和地名，[Frankfurter](https://frankfurter.dev/) 提供汇率。免费天气接口限非商业使用。
- [PeerJS](https://peerjs.com/client/getting-started) 用于点对点协作。图片来源见 `credits.json`。Lucide、PeerJS 等授权文本已内嵌到网页底部的「数据来源」。


京都首日包含一小片可离线查看的真实底图，详见 `MAP-NOTICE.md`。其他区域及缩放级别仍需联网。四张京都站点实景图来自 Wikimedia Commons，照片及授权链接见应用右上角头像内的「数据来源与授权」及 `credits.json`。
