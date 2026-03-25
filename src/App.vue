<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import MapCanvas from '@/components/MapCanvas.vue'
import { LOCAL_DATASET, DEFAULT_REMOTE_BASE } from '@/lib/catalog'
import { loadDatasetMetadata, buildRemoteMetadata } from '@/lib/tileMetadata'
import type { TileDatasetMetadata } from '@/types/tile'

// ──────────────────────────── 数据源模式 & 对比模式 ────────────────────────────
type SourceMode = 'local' | 'remote'
const sourceMode = ref<SourceMode>('local')

const isSwipeMode = ref(false)
const swipeOrientation = ref<'vertical' | 'horizontal'>('vertical')

// 远程配置
const remoteBaseInput = ref(DEFAULT_REMOTE_BASE)
const remoteMinZoom = ref(12)
const remoteMaxZoom = ref(20)
// 中心经纬度（用于切换后自动定位）
const remoteCenterLon = ref(126.63)
const remoteCenterLat = ref(45.75)

// 当前激活的瓦片 URL 模板（直接驱动 MapCanvas）
const activeTileUrl = computed(() => {
  if (sourceMode.value === 'remote') {
    const base = remoteBaseInput.value.replace(/\/$/, '')
    return `${base}/{z}/{x}/{y}.png`
  }
  return LOCAL_DATASET.tileUrlTemplate
})

// ──────────────────────────── 地图状态 ────────────────────────────
const metadata = ref<TileDatasetMetadata | null>(null)
const loading = ref(true)
const error = ref('')
const opacity = ref(1)
const secondOpacity = ref(1) // 对比模式下的第二图层透明度
const showBasemap = ref(true)
const viewState = ref({ zoom: 0, lon: 0, lat: 0 })
const mapCanvas = ref<InstanceType<typeof MapCanvas> | null>(null)

// 点击坐标
const clickInfo = ref<{ lon: number; lat: number; pixelX: number; pixelY: number } | null>(null)
const copiedKey = ref('')
const copyText = (text: string, key: string) => {
  navigator.clipboard.writeText(text).then(() => {
    copiedKey.value = key
    setTimeout(() => { copiedKey.value = '' }, 1800)
  })
}

// GeoJSON 覆盖物
const geojsonData = ref<string | object | null>(null)
const geojsonFileName = ref('')

const handleGeojsonUpload = (event: Event) => {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = (e) => {
    try {
      geojsonData.value = JSON.parse(e.target?.result as string)
      geojsonFileName.value = file.name
    } catch (err) {
      alert('解析 GeoJSON 失败，请检查文件格式。')
    }
  }
  reader.readAsText(file)
}
const clearGeojson = () => {
  geojsonData.value = null
  geojsonFileName.value = ''
}

const boundsText = computed(() => {
  if (!metadata.value) return '--'
  const { minX, minY, maxX, maxY } = metadata.value.bounds
  return `${minX.toFixed(6)}, ${minY.toFixed(6)} -> ${maxX.toFixed(6)}, ${maxY.toFixed(6)}`
})

// ──────────────────────────── 加载逻辑 ────────────────────────────
const loadMetadata = async () => {
  loading.value = true
  error.value = ''
  try {
    if (sourceMode.value === 'remote') {
      // 远程 XYZ 瓦片：无 XML，使用中心点构建元数据
      metadata.value = buildRemoteMetadata(
        'MinIO XYZ Tiles',
        remoteMinZoom.value,
        remoteMaxZoom.value,
        remoteCenterLon.value,
        remoteCenterLat.value
      )
    } else {
      metadata.value = await loadDatasetMetadata(LOCAL_DATASET)
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : '读取瓦片元数据失败'
  } finally {
    loading.value = false
  }
}

// 切换数据源时自动重新加载
watch(sourceMode, () => {
  metadata.value = null
  loadMetadata()
})

const applyRemoteConfig = () => {
  metadata.value = null
  loadMetadata()
}

onMounted(loadMetadata)
</script>

<template>
  <div class="app-shell">
    <aside class="control-panel">
      <div class="panel-eyebrow">ORTHO TILE CONSOLE</div>
      <h1 class="panel-title">TIF 瓦片浏览器</h1>
      <p class="panel-copy">
        支持本地 TMS 瓦片和公网 MinIO XYZ 瓦片，可随时切换数据源。
      </p>

      <!-- ① 数据源切换 -->
      <section class="section-card">
        <div class="section-head">
          <span>数据源</span>
          <span class="status-chip" :class="loading ? 'status-chip--warn' : error ? 'status-chip--bad' : 'status-chip--ok'">
            {{ loading ? '读取中' : error ? '异常' : '就绪' }}
          </span>
        </div>

        <!-- 切换按钮 -->
        <div class="source-toggle">
          <button
            class="toggle-btn"
            :class="sourceMode === 'local' ? 'toggle-btn--active' : ''"
            type="button"
            @click="sourceMode = 'local'"
          >
            🗂 本地 TMS
          </button>
          <button
            class="toggle-btn"
            :class="sourceMode === 'remote' ? 'toggle-btn--active' : ''"
            type="button"
            @click="sourceMode = 'remote'"
          >
            🌐 公网 MinIO
          </button>
        </div>

        <hr class="panel-divider" />
        
        <div class="section-head">
          <span>视图模式</span>
        </div>
        <div class="source-toggle">
          <button
            class="toggle-btn"
            :class="!isSwipeMode ? 'toggle-btn--active' : ''"
            type="button"
            @click="isSwipeMode = false"
          >
            显示单图层
          </button>
          <button
            class="toggle-btn"
            :class="isSwipeMode ? 'toggle-btn--active' : ''"
            type="button"
            @click="isSwipeMode = true"
          >
            开启变化检测
          </button>
        </div>
        
        <template v-if="isSwipeMode">
          <div class="source-toggle" style="margin-top:-6px;">
            <button
              class="toggle-btn"
              :class="swipeOrientation === 'vertical' ? 'toggle-btn--active' : ''"
              type="button"
              @click="swipeOrientation = 'vertical'"
            >
              ◫ 左右分割
            </button>
            <button
              class="toggle-btn"
              :class="swipeOrientation === 'horizontal' ? 'toggle-btn--active' : ''"
              type="button"
              @click="swipeOrientation = 'horizontal'"
            >
              ⬒ 上下分割
            </button>
          </div>
        </template>

        <!-- 远程配置（仅 remote 模式显示） -->
        <template v-if="sourceMode === 'remote'">
          <label class="remote-url-label">MinIO 瓦片前缀地址</label>
          <input
            v-model="remoteBaseInput"
            class="remote-url-input"
            type="text"
            placeholder="http://host/bucket/path/"
            @keydown.enter="applyRemoteConfig"
          />
          <div class="zoom-row">
            <label class="zoom-field">
              <span class="remote-url-label">最小层级</span>
              <input v-model.number="remoteMinZoom" class="zoom-input" type="number" min="0" max="24" />
            </label>
            <label class="zoom-field">
              <span class="remote-url-label">最大层级</span>
              <input v-model.number="remoteMaxZoom" class="zoom-input" type="number" min="0" max="24" />
            </label>
          </div>
          <div class="zoom-row">
            <label class="zoom-field">
              <span class="remote-url-label">中心经度</span>
              <input v-model.number="remoteCenterLon" class="zoom-input" type="number" step="0.001" placeholder="126.63" />
            </label>
            <label class="zoom-field">
              <span class="remote-url-label">中心纬度</span>
              <input v-model.number="remoteCenterLat" class="zoom-input" type="number" step="0.001" placeholder="45.75" />
            </label>
          </div>
          <button class="action-button" type="button" @click="applyRemoteConfig">应用配置</button>
          <p class="dataset-note" style="margin-top:8px">
            瓦片读取：<code>{{ activeTileUrl }}</code>
          </p>
        </template>
        <template v-else>
          <div class="dataset-name">{{ LOCAL_DATASET.label }}</div>
          <div class="dataset-note">{{ LOCAL_DATASET.note }}</div>
          <button class="action-button" type="button" @click="loadMetadata" style="margin-top:10px">
            重新读取 tilemapresource.xml
          </button>
        </template>

        <p v-if="error" class="error-text">{{ error }}</p>
      </section>

      <!-- ② 影像与图层控制 -->
      <section class="section-card">
        <div class="section-head">
          <span>图层控制</span>
          <span v-if="!isSwipeMode">{{ Math.round(opacity * 100) }}%</span>
        </div>
        <template v-if="isSwipeMode">
          <label class="range-field">
            <span>图层 1 ({{ swipeOrientation === 'vertical' ? '左侧' : '上部' }}) 透明度: {{ Math.round(opacity * 100) }}%</span>
            <input v-model="opacity" type="range" min="0.2" max="1" step="0.05" />
          </label>
          <label class="range-field">
            <span>图层 2 ({{ swipeOrientation === 'vertical' ? '右侧' : '下部' }}) 透明度: {{ Math.round(secondOpacity * 100) }}%</span>
            <input v-model="secondOpacity" type="range" min="0.2" max="1" step="0.05" />
          </label>
        </template>
        <template v-else>
          <label class="range-field">
            <span>影像透明度</span>
            <input v-model="opacity" type="range" min="0.2" max="1" step="0.05" />
          </label>
        </template>
        <label class="toggle-field">
          <input v-model="showBasemap" type="checkbox" />
          <span>叠加 OSM 底图参照</span>
        </label>
        
        <hr class="panel-divider" />
        
        <div class="geojson-control">
          <span class="remote-url-label">GeoJSON 航线/覆盖物</span>
          <div v-if="geojsonData" class="geojson-active">
            <span class="geojson-name" :title="geojsonFileName">📄 {{ geojsonFileName }}</span>
            <button class="coord-close-btn geojson-clear" @click="clearGeojson" title="清除图层">✕</button>
          </div>
          <div v-else class="geojson-upload-box">
            <input type="file" id="geojson-input" accept=".geojson,.json" class="sr-only" @change="handleGeojsonUpload" />
            <label for="geojson-input" class="action-button action-button--ghost geojson-upload-btn">
              📁 加载 GeoJSON 文件
            </label>
          </div>
        </div>

        <button class="action-button action-button--ghost" type="button" @click="mapCanvas?.fitToDataset()" :disabled="!metadata" style="margin-top:14px">
          定位到影像范围
        </button>
      </section>

      <!-- ③ 元数据指标 -->
      <section class="section-card section-card--metrics">
        <div class="metric-item">
          <span class="metric-label">Zoom Range</span>
          <span class="metric-value">{{ metadata ? `${metadata.minZoom} - ${metadata.maxZoom}` : '--' }}</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Tile Size</span>
          <span class="metric-value">{{ metadata ? `${metadata.tileSize}px` : '--' }}</span>
        </div>
        <div class="metric-item">
          <span class="metric-label">Current View</span>
          <span class="metric-value">Z{{ viewState.zoom }} / {{ viewState.lon }}, {{ viewState.lat }}</span>
        </div>
        <div class="metric-item metric-item--wide">
          <span class="metric-label">Bounds</span>
          <span class="metric-value metric-value--tiny">{{ boundsText }}</span>
        </div>
        <div class="metric-item metric-item--wide">
          <span class="metric-label">Tile URL</span>
          <span class="metric-value metric-value--tiny">{{ activeTileUrl }}</span>
        </div>
      </section>
    </aside>

    <main class="map-stage">
      <header class="stage-header">
        <div>
          <div class="stage-kicker">Vite + Vue 3 + OpenLayers</div>
          <div class="stage-title">TMS / XYZ Orthophoto Viewer</div>
        </div>
        <div class="stage-badge">{{ metadata?.srs ?? 'Waiting' }}</div>
      </header>

      <div class="map-frame">
        <MapCanvas
          ref="mapCanvas"
          :metadata="metadata"
          :opacity="opacity"
          :second-opacity="secondOpacity"
          :show-basemap="showBasemap"
          :tile-url-template="activeTileUrl"
          :geojson="geojsonData"
          :is-swipe-mode="isSwipeMode"
          :swipe-orientation="swipeOrientation"
          @view-change="viewState = $event"
          @map-click="clickInfo = $event"
        />
        <div class="map-overlay">
          <div>{{ sourceMode === 'remote' ? '🌐 公网 MinIO XYZ' : '🗂 本地 TMS' }}：{{ metadata?.title ?? '加载中' }}</div>
          <div>格式：{{ sourceMode === 'remote' ? '{z}/{x}/{y}.png（标准 XYZ）' : '{z}/{x}/{-y}.png（TMS）' }}</div>
        </div>

        <!-- 点击坐标信息面板 -->
        <transition name="coord-fade">
          <div v-if="clickInfo" class="coord-card">
            <div class="coord-card__title">📍 点击坐标</div>
            <div class="coord-row">
              <span class="coord-label">经纬度</span>
              <code class="coord-value">{{ clickInfo.lon.toFixed(8) }}, {{ clickInfo.lat.toFixed(8) }}</code>
              <button
                class="coord-copy-btn"
                :class="{ 'coord-copy-btn--ok': copiedKey === 'lonlat' }"
                @click="copyText(`${clickInfo.lon.toFixed(8)},${clickInfo.lat.toFixed(8)}`, 'lonlat')"
              >{{ copiedKey === 'lonlat' ? '✓' : '复制' }}</button>
            </div>
            <div class="coord-row">
              <span class="coord-label">像素位置</span>
              <code class="coord-value">X: {{ clickInfo.pixelX }}, Y: {{ clickInfo.pixelY }}</code>
              <button
                class="coord-copy-btn"
                :class="{ 'coord-copy-btn--ok': copiedKey === 'pixel' }"
                @click="copyText(`${clickInfo.pixelX},${clickInfo.pixelY}`, 'pixel')"
              >{{ copiedKey === 'pixel' ? '✓' : '复制' }}</button>
            </div>
            <button class="coord-close-btn" @click="clickInfo = null">✕</button>
          </div>
        </transition>
      </div>
    </main>
  </div>
</template>
