# 京都首屏地图数据

本项目的 `kyoto.json` 是京都东山区附近的离线底图节选，来源为 [OpenFreeMap](https://openfreemap.org/) 的 `20261227_080001_pt` 数据快照。保留部分地理图层，减少非必要标注与字段，共 18 个矢量图块。它不包含个人的行程或定位数据。

- © [OpenMapTiles](https://openmaptiles.org/)，[图层结构中的制图设计](https://github.com/openmaptiles/openmaptiles)采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。此地图数据库节选按 [Open Data Commons Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 发布。原始数据来自 [OpenFreeMap 公共图块](https://tiles.openfreemap.org/planet)。地图数据许可适用于地图数据本身。

每个键为 `z/x/y`，值为经 gzip 压缩后用 Base64 编码的 Mapbox Vector Tile protobuf。可从源码包直接取得这份独立数据文件。
