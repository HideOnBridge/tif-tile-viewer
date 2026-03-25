export interface TileDatasetConfig {
  id: string
  label: string
  sourceType: 'local' | 'remote'
  /** 本地数据集: /local-tiles/... XML 路径；远程数据集: tilemapresource.xml 的完整 URL */
  manifestUrl: string
  tileUrlTemplate: string
  note: string
  /** 远程数据集的公网前缀，例如 http://202.118.219.82:9000/dock/ */
  remoteBaseUrl?: string
}

export interface TileBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface TileDatasetMetadata {
  title: string
  srs: string
  bounds: TileBounds
  extent3857: [number, number, number, number]
  origin: { x: number; y: number }
  minZoom: number
  maxZoom: number
  tileSize: number
  profile: string
}
