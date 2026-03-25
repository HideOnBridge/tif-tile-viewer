import { transformExtent } from 'ol/proj'
import type { TileBounds, TileDatasetConfig, TileDatasetMetadata } from '@/types/tile'

const isLonLatBounds = (bounds: TileBounds) =>
  Math.abs(bounds.minX) <= 180 &&
  Math.abs(bounds.maxX) <= 180 &&
  Math.abs(bounds.minY) <= 90 &&
  Math.abs(bounds.maxY) <= 90

const toExtent3857 = (bounds: TileBounds): [number, number, number, number] => {
  if (isLonLatBounds(bounds)) {
    return transformExtent([bounds.minX, bounds.minY, bounds.maxX, bounds.maxY], 'EPSG:4326', 'EPSG:3857') as [
      number,
      number,
      number,
      number
    ]
  }
  return [bounds.minX, bounds.minY, bounds.maxX, bounds.maxY]
}

export async function loadDatasetMetadata(dataset: TileDatasetConfig): Promise<TileDatasetMetadata> {
  const response = await fetch(dataset.manifestUrl)
  if (!response.ok) {
    throw new Error(`无法读取 ${dataset.manifestUrl}`)
  }

  const xmlText = await response.text()
  const xml = new DOMParser().parseFromString(xmlText, 'application/xml')
  const tileMap = xml.querySelector('TileMap')
  const boundingBox = xml.querySelector('BoundingBox')
  const origin = xml.querySelector('Origin')
  const tileFormat = xml.querySelector('TileFormat')
  const tileSets = [...xml.querySelectorAll('TileSet')]
  const profile = xml.querySelector('TileSets')?.getAttribute('profile') ?? 'mercator'

  if (!tileMap || !boundingBox || !origin || !tileFormat || tileSets.length === 0) {
    throw new Error('tilemapresource.xml 结构不完整')
  }

  const bounds: TileBounds = {
    minX: Number(boundingBox.getAttribute('minx')),
    minY: Number(boundingBox.getAttribute('miny')),
    maxX: Number(boundingBox.getAttribute('maxx')),
    maxY: Number(boundingBox.getAttribute('maxy'))
  }

  const zoomOrders = tileSets
    .map((item) => Number(item.getAttribute('order')))
    .filter((value) => !Number.isNaN(value))
    .sort((a, b) => a - b)

  return {
    title: tileMap.querySelector('Title')?.textContent?.trim() || dataset.label,
    srs: tileMap.querySelector('SRS')?.textContent?.trim() || 'EPSG:3857',
    bounds,
    extent3857: toExtent3857(bounds),
    origin: {
      x: Number(origin.getAttribute('x')),
      y: Number(origin.getAttribute('y'))
    },
    minZoom: zoomOrders[0],
    maxZoom: zoomOrders[zoomOrders.length - 1],
    tileSize: Number(tileFormat.getAttribute('width')) || 256,
    profile
  }
}

/**
 * 为没有 tilemapresource.xml 的远程 XYZ 数据集（如 MinIO）直接构建元数据。
 * centerLon / centerLat 为瓦片覆盖区域的大致中心坐标（WGS84），
 * 函数会在中心点周围生成一个小范围边界框用于自动定位；
 * 不传则默认全球范围（会导致地图缩到全球视角）。
 */
export function buildRemoteMetadata(
  label: string,
  minZoom: number,
  maxZoom: number,
  centerLon?: number,
  centerLat?: number
): TileDatasetMetadata {
  let b: TileBounds
  if (centerLon !== undefined && centerLat !== undefined) {
    // 在中心点周围创建一个约 ±0.05° 的小边界框，让 fitToDataset 定位到正确位置
    const delta = 0.05
    b = {
      minX: centerLon - delta,
      minY: centerLat - delta,
      maxX: centerLon + delta,
      maxY: centerLat + delta
    }
  } else {
    b = { minX: -180, minY: -85, maxX: 180, maxY: 85 }
  }
  return {
    title: label,
    srs: 'EPSG:3857',
    bounds: b,
    extent3857: toExtent3857(b),
    origin: { x: b.minX, y: b.minY },
    minZoom,
    maxZoom,
    tileSize: 256,
    profile: 'mercator'
  }
}
