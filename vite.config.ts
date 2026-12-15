import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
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
    // 只有 Worker 會用到 web-ifc。不先列出來的話，第一次載入 IFC 時開發伺服器會重新整理頁面。
    include: ['web-ifc'],
  },
})
