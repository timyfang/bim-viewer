import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ command, isPreview }) => ({
  // 部署在 https://timyfang.github.io/bim-viewer/，所有檔案都在這個路徑底下。開發伺服器不受影響。
  base: command === 'build' || isPreview ? '/bim-viewer/' : '/',
  plugins: [react()],
  build: {
    // 題目要求支援 Chrome / Edge 90+，Vite 8 預設是 Chrome 111。
    target: ['chrome90', 'edge90'],
    // 主程式約 800 kB，大多是一開始就需要的 three.js。web-ifc 在 Worker 裡，載入 IFC 時才下載。
    chunkSizeWarningLimit: 1000,
  },
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    // 只在 Worker 裡使用的套件都要列在這裡。否則開發伺服器第一次用到時才會發現，
    // 並重新整理頁面，使用者正在編輯的場景就會消失。
    include: ['web-ifc', 'fflate'],
  },
}))
