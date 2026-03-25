<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import Map from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import OSM from 'ol/source/OSM'
import XYZ from 'ol/source/XYZ'
import { ScaleLine, defaults as defaultControls } from 'ol/control'
import { toLonLat } from 'ol/proj'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import GeoJSON from 'ol/format/GeoJSON'
import { Style, Stroke, Fill, Circle as CircleStyle } from 'ol/style'
import Swipe from 'ol-ext/control/Swipe'
import 'ol-ext/dist/ol-ext.min.css'
import type { TileDatasetMetadata } from '@/types/tile'

const props = defineProps<{
  metadata: TileDatasetMetadata | null
  tileUrlTemplate: string
  opacity: number
  showBasemap: boolean
  geojson?: string | object | null
  // 卷帘/对比模式配置
  isSwipeMode?: boolean
  swipeOrientation?: 'vertical' | 'horizontal'
  secondTileUrlTemplate?: string
  secondOpacity?: number
}>()

const emit = defineEmits<{
  (event: 'view-change', payload: { zoom: number; lon: number; lat: number }): void
  (event: 'map-click', payload: { lon: number; lat: number; pixelX: number; pixelY: number }): void
}>()

const mapTarget = shallowRef<HTMLDivElement | null>(null)
const mapInstance = shallowRef<Map | null>(null)
const baseLayer = shallowRef<TileLayer<OSM> | null>(null)
const orthophotoLayer = shallowRef<TileLayer<XYZ> | null>(null)
const secondOrthophotoLayer = shallowRef<TileLayer<XYZ> | null>(null)
const vectorLayer = shallowRef<VectorLayer<VectorSource> | null>(null)
const swipeControl = shallowRef<Swipe | null>(null)

const initialZoom = computed(() => props.metadata?.minZoom ?? 17)

const emitViewState = () => {
  const view = mapInstance.value?.getView()
  const center = view?.getCenter()
  if (!view || !center) return
  const [lon, lat] = toLonLat(center)
  emit('view-change', {
    zoom: Number((view.getZoom() ?? initialZoom.value).toFixed(2)),
    lon: Number(lon.toFixed(6)),
    lat: Number(lat.toFixed(6))
  })
}

const fitToDataset = () => {
  const view = mapInstance.value?.getView()
  if (!view || !props.metadata) return
  view.fit(props.metadata.extent3857, {
    padding: [56, 56, 56, 56],
    duration: 450,
    maxZoom: props.metadata.maxZoom
  })
}

watch(
  () => props.metadata,
  (metadata) => {
    if (!metadata || !mapInstance.value || !orthophotoLayer.value) return

    orthophotoLayer.value.setSource(
      new XYZ({
        attributions: 'Local TMS',
        maxZoom: metadata.maxZoom,
        minZoom: metadata.minZoom,
        transition: 0,
        url: props.tileUrlTemplate,
        wrapX: false
      })
    )

    const view = mapInstance.value.getView()
    view.setMinZoom(metadata.minZoom)
    view.setMaxZoom(metadata.maxZoom + 1)
    fitToDataset()
    emitViewState()
  },
  { immediate: true }
)

// 当 tileUrlTemplate 改变时（切换数据源）刷新瓦片图层
watch(
  () => props.tileUrlTemplate,
  (url) => {
    if (!orthophotoLayer.value) return
    const currentSource = orthophotoLayer.value.getSource()
    if (currentSource && currentSource.getUrls()?.includes(url)) return
    orthophotoLayer.value.setSource(
      new XYZ({
        attributions: props.metadata ? 'TMS' : '',
        maxZoom: props.metadata?.maxZoom ?? 22,
        minZoom: props.metadata?.minZoom ?? 0,
        transition: 0,
        url,
        wrapX: false
      })
    )
  }
)

watch(
  () => props.secondTileUrlTemplate,
  (url) => {
    if (!secondOrthophotoLayer.value || !url) return
    const currentSource = secondOrthophotoLayer.value.getSource()
    if (currentSource && currentSource.getUrls()?.includes(url)) return
    secondOrthophotoLayer.value.setSource(
      new XYZ({
        attributions: props.metadata ? 'TMS 2' : '',
        maxZoom: props.metadata?.maxZoom ?? 22,
        minZoom: props.metadata?.minZoom ?? 0,
        transition: 0,
        url,
        wrapX: false
      })
    )
  }
)

watch(
  () => props.opacity,
  (value) => {
    orthophotoLayer.value?.setOpacity(value)
  },
  { immediate: true }
)

watch(
  () => props.secondOpacity,
  (value) => {
    secondOrthophotoLayer.value?.setOpacity(value ?? 1)
  },
  { immediate: true }
)

watch(
  () => props.showBasemap,
  (value) => {
    baseLayer.value?.setVisible(value)
  },
  { immediate: true }
)

watch(
  () => props.geojson,
  (data) => {
    if (!vectorLayer.value) return
    const source = vectorLayer.value.getSource()
    if (!source) return
    source.clear()
    
    if (data) {
      try {
        const format = new GeoJSON()
        const features = format.readFeatures(typeof data === 'string' ? data : JSON.stringify(data), {
          featureProjection: 'EPSG:3857',
        })
        source.addFeatures(features)
        
        // 可选：如果加载了 geojson，自动调整视野到数据范围
        if (features.length > 0) {
          const extent = source.getExtent()
          if (extent) {
            mapInstance.value?.getView().fit(extent, { padding: [40, 40, 40, 40], duration: 500, maxZoom: 20 })
          }
        }
      } catch (err) {
        console.error('Failed to parse GeoJSON:', err)
      }
    }
  },
  { immediate: true }
)

// 监听卷帘模式的开关与方向配置
watch(
  [() => props.isSwipeMode, () => props.swipeOrientation],
  ([isSwipe, orientation]) => {
    if (!mapInstance.value || !orthophotoLayer.value || !secondOrthophotoLayer.value) return

    const map = mapInstance.value

    // 清理旧的 swipe 控件和第二图层
    if (swipeControl.value) {
      map.removeControl(swipeControl.value)
      swipeControl.value = null
    }
    map.removeLayer(secondOrthophotoLayer.value)

    if (isSwipe) {
      map.addLayer(secondOrthophotoLayer.value)
      // 注意：ol-ext 中 orientation: 'vertical' 表示使用一条竖直的分割线（水平分割左右）
      const olOrientation = orientation === 'horizontal' ? 'horizontal' : 'vertical'
      swipeControl.value = new Swipe({ orientation: olOrientation })
      map.addControl(swipeControl.value)

      // 左侧 / 顶层
      swipeControl.value.addLayer(orthophotoLayer.value)
      // 右侧 / 底层
      swipeControl.value.addLayer(secondOrthophotoLayer.value, true)
    }
  },
  { immediate: true }
)

onMounted(() => {
  baseLayer.value = new TileLayer({
    source: new OSM(),
    visible: props.showBasemap
  })

  orthophotoLayer.value = new TileLayer({
    opacity: props.opacity,
    source: new XYZ({
      transition: 0,
      url: props.tileUrlTemplate,
      wrapX: false
    })
  })

  secondOrthophotoLayer.value = new TileLayer({
    opacity: props.secondOpacity ?? 1,
    source: new XYZ({
      transition: 0,
      url: props.secondTileUrlTemplate || props.tileUrlTemplate,
      wrapX: false
    })
  })

  // GeoJSON 矢量图层（带基础样式）
  vectorLayer.value = new VectorLayer({
    source: new VectorSource(),
    style: new Style({
      stroke: new Stroke({ color: '#ffcc33', width: 3 }),
      fill: new Fill({ color: 'rgba(255, 204, 51, 0.2)' }),
      image: new CircleStyle({ radius: 5, fill: new Fill({ color: '#ffcc33' }) })
    })
  })

  mapInstance.value = new Map({
    controls: defaultControls({ rotate: false }).extend([new ScaleLine({ units: 'metric' })]),
    layers: [baseLayer.value, orthophotoLayer.value, vectorLayer.value],
    target: mapTarget.value ?? undefined,
    view: new View({
      center: [0, 0],
      zoom: initialZoom.value
    })
  })

  const view = mapInstance.value.getView()
  view.on('change:center', emitViewState)
  view.on('change:resolution', emitViewState)

  // 点击地图：发出经纬度 + 屏幕像素坐标
  mapInstance.value.on('singleclick', (evt) => {
    const [lon, lat] = toLonLat(evt.coordinate)
    emit('map-click', {
      lon: Number(lon.toFixed(8)),
      lat: Number(lat.toFixed(8)),
      pixelX: Math.round(evt.pixel[0]),
      pixelY: Math.round(evt.pixel[1])
    })
  })

  if (props.metadata) {
    fitToDataset()
  }
})

onUnmounted(() => {
  mapInstance.value?.setTarget(undefined)
})

defineExpose({ fitToDataset })
</script>

<template>
  <div ref="mapTarget" class="map-canvas"></div>
</template>
