import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  build: {
    // 題目要求支援 Chrome / Edge 90+，Vite 8 預設是 Chrome 111。
    target: ['chrome90', 'edge90'],
  },
})
