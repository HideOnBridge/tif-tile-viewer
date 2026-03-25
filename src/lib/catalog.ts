import type { TileDatasetConfig } from '@/types/tile'

export const DEFAULT_REMOTE_BASE = 'http://202.118.219.82:9000/dock/map/map2/'

export const LOCAL_DATASET: TileDatasetConfig = {
  id: 'orthophoto-local',
  label: 'Orthophoto TMS（本地）',
  sourceType: 'local',
  manifestUrl: '/local-tiles/orthophoto/tilemapresource.xml',
  tileUrlTemplate: '/local-tiles/orthophoto/{z}/{x}/{-y}.png',
  note: 'WebODM 导出的正射影像 TMS 瓦片，直接读取本地目录中的文件。'
}

/**
 * 根据远程前缀（如 http://202.118.219.82:9000/dock/orthophoto/）动态生成远程数据集配置。
 * remoteBase 末尾的 "/" 可有可无。
 */
export function buildRemoteDataset(remoteBase: string): TileDatasetConfig {
  const base = remoteBase.replace(/\/$/, '')
  return {
    id: 'orthophoto-remote',
    label: 'Orthophoto TMS（公网 MinIO）',
    sourceType: 'remote',
    remoteBaseUrl: base,
    manifestUrl: `${base}/tilemapresource.xml`,
    tileUrlTemplate: `${base}/{z}/{x}/{y}.png`,
    note: `从 MinIO 公网地址加载 TMS 瓦片：${base}`
  }
}

export const DATASETS: TileDatasetConfig[] = [LOCAL_DATASET]
