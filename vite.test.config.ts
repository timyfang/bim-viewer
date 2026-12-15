import { defineConfig } from 'vite'

/** 把測試編譯成 Node 可以執行的檔案，再交給 Node 內建的測試工具。 */
export default defineConfig({
  plugins: [
    {
      name: 'three-without-webgl',
      enforce: 'pre',
      resolveId(source, importer) {
        // 替代檔自己要引用原本的 three.js。
        if (source !== 'three' || importer?.endsWith('/threeWithoutWebGL.ts')) return null
        return this.resolve('/tests/threeWithoutWebGL.ts')
      },
    },
  ],
  publicDir: false,
  logLevel: 'warn',
  build: {
    ssr: 'tests/all.ts',
    outDir: 'node_modules/.tests',
    emptyOutDir: true,
    target: 'node20',
    sourcemap: true,
  },
})
