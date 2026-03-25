import { defineConfig, Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import fs from 'node:fs'
import path from 'node:path'

const TILE_ROOTS: Record<string, string> = {
  orthophoto: '/Users/apple/Downloads/03-orthophoto_tiles',
  map: '/Users/apple/Downloads/map'
}

function localTileServer(): Plugin {
  const resolveFile = (reqPath: string) => {
    const cleanPath = decodeURIComponent(reqPath.split('?')[0])
    const parts = cleanPath.replace(/^\/local-tiles\//, '').split('/').filter(Boolean)
    const dataset = parts.shift()
    if (!dataset || !(dataset in TILE_ROOTS)) {
      return null
    }

    const root = path.resolve(TILE_ROOTS[dataset])
    const resolved = path.resolve(path.join(root, ...parts))
    if (!resolved.startsWith(root)) {
      return null
    }
    return resolved
  }

  const contentType = (filePath: string) => {
    if (filePath.endsWith('.png')) return 'image/png'
    if (filePath.endsWith('.jpg') || filePath.endsWith('.jpeg')) return 'image/jpeg'
    if (filePath.endsWith('.xml')) return 'application/xml; charset=utf-8'
    if (filePath.endsWith('.json')) return 'application/json; charset=utf-8'
    return 'application/octet-stream'
  }

  const middleware = (req: { url?: string }, res: NodeJS.WritableStream & { statusCode: number; setHeader(name: string, value: string): void; end(body?: string): void }, next: () => void) => {
    if (!req.url || !req.url.startsWith('/local-tiles/')) {
      next()
      return
    }

    const filePath = resolveFile(req.url)
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.statusCode = 404
      res.end('Tile not found')
      return
    }

    res.setHeader('Content-Type', contentType(filePath))
    fs.createReadStream(filePath).pipe(res)
  }

  return {
    name: 'local-tile-server',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    }
  }
}

export default defineConfig({
  plugins: [vue(), localTileServer()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/minio-proxy': {
        target: 'http://202.118.219.82:9000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/minio-proxy/, '')
      }
    }
  },
  preview: {
    port: 4173
  }
})
