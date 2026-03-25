declare module 'ol-ext/control/Swipe' {
  import Control from 'ol/control/Control'
  import Layer from 'ol/layer/Layer'

  export interface SwipeOptions {
    layers?: Layer | Layer[]
    rightLayers?: Layer | Layer[]
    className?: string
    position?: number
    orientation?: 'vertical' | 'horizontal'
  }

  export default class Swipe extends Control {
    constructor(options?: SwipeOptions)
    addLayer(layer: Layer, right?: boolean): void
    removeLayer(layer: Layer): void
  }
}
