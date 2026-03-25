# TIF Tile Viewer

基于 `vite + vue3 + openlayers` 的本地正射影像瓦片浏览器。

## 特性

- 直接读取当前机器上的 TMS 瓦片目录，不复制 `03-orthophoto_tiles`
- 自动解析 `tilemapresource.xml`
- 自动 fit 到影像范围
- 支持底图开关、影像透明度调整、当前视图信息显示
- 使用 OpenLayers 渲染 `/{z}/{x}/{-y}.png` 形式的本地 TMS

## 默认数据源

- `orthophoto -> /Users/apple/Downloads/03-orthophoto_tiles`

如需改路径，编辑 [vite.config.ts](/Users/apple/Downloads/tif-tile-viewer/vite.config.ts) 里的 `TILE_ROOTS`。

## 运行

```bash
cd /Users/apple/Downloads/tif-tile-viewer
npm install
npm run dev
```

打开：`http://localhost:5173`

## 构建

```bash
npm run build
npm run preview
```

`preview` 也会继续通过本地中间件读取 `03-orthophoto_tiles`。
