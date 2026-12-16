# BIM 3D 檢視器

純瀏覽器端的 BIM 3D 檢視器：載入 IFC 模型，選取並移動、旋轉、縮放個別構件，加入 GLB 物件，再把整個場景存成一個專案檔。沒有後端。

- 要做什麼、做到什麼程度：[docs/SPEC.md](docs/SPEC.md)
- 目前做到哪裡：[docs/PROGRESS.md](docs/PROGRESS.md)

## 技術決定

這些已經定案，要改之前先問使用者。

- **框架**：React + TypeScript + Vite。
- **3D**：three.js。
- **IFC 解析**：web-ifc，版本固定在 `0.0.77`（不加 `^`），原因見「相容性限制」。不要用 web-ifc-three，它已停止維護。
- **構件結構**：每個 IFC 構件是一個可單獨選取的 `Group`，旋轉中心在構件自己的中心，不是模型原點。
- **GLB 物件的原點**：在模型底部的中心，縮放和旋轉都以它為準，縮放後物件仍然貼著地面。
- **專案檔**：一個 zip，內含 `project.json`（各物件的位置、旋轉、縮放）和原始的 IFC、GLB 檔。只開這一個檔就能完整還原。
- **一個專案只有一個 IFC**：已有 IFC 時再載入另一個，會取代原本的。GLB 物件可以有多個。
- **`.gltf` 的附屬檔案**：支援一次選取 `.gltf` 和它的 `.bin`、貼圖，並一起存進專案檔。缺檔時列出缺少的檔名。
- **儲存方式**：用 File System Access API，第一次儲存時選擇位置，之後 `Ctrl+S` 直接覆寫同一個檔案。瀏覽器不支援時改為下載。
- **測試檔**：`.ifc`、`.glb` 放在 `public/samples/`，列入 `.gitignore`，不進 Git，也不使用 Git LFS。

## 開發時的注意事項

- **只在 Worker 裡使用的套件**，要加進 `vite.config.ts` 的 `optimizeDeps.include`。否則 `npm run dev` 第一次用到時會重新整理頁面，編輯中的場景會消失。測試這一點要先刪除 `node_modules/.vite`。
- **檔案的路徑**：建置版放在 `/bim-viewer/` 底下，開發伺服器則是 `/`。引用 `public/` 的檔案時，前面要加 `import.meta.env.BASE_URL`，不能寫死 `/`。
- **推送到 `main`** 會自動部署到 GitHub Pages，設定在 `.github/workflows/deploy.yml`。

## 相容性限制

題目要求支援 Chrome / Edge 90+，工具的預設值達不到，所以：

- Vite 8 預設的建置目標是 Chrome 111，必須把 `build.target` 設為 `['chrome90', 'edge90']`。
- `build.target` 只轉換語法，不會補上缺少的 API。使用較新的瀏覽器 API 前，先查 Chrome 90 是否支援。
- web-ifc 不要升級到 `0.0.78` 以上。那之後的建置設定啟用了 WASM SIMD（Chrome 91+）和原生例外處理（Chrome 95+）。

## 常用指令

需要 Node.js 20.19+ 或 22.12+。

```bash
npm install       # 安裝套件
npm run dev       # 啟動開發伺服器
npm run build     # 型別檢查 + 正式建置
npm run preview   # 在本機預覽建置結果，網址是 http://localhost:4173/bim-viewer/
npm run samples   # 下載測試檔到 public/samples/
npm test          # 自動測試：復原、重做、拖曳控制桿、重設視角、專案檔、數值輸入
npm run test:browser -- <瀏覽器執行檔>   # 建置後，在指定的瀏覽器走一遍完整流程
```

## 打包交件

只打包已經 commit 的內容，再加入不在 Git 裡的測試檔。產生的 `bim-viewer.zip` 已列入 `.gitignore`。

```bash
git archive --format=zip -o bim-viewer.zip \
  --prefix=bim-viewer/public/samples/ \
  --add-file=public/samples/Building-Architecture.ifc \
  --add-file=public/samples/wall-with-opening-and-window.ifc \
  --add-file=public/samples/BasePalmTree01.glb \
  --prefix=bim-viewer/ HEAD
```

## 一項工作算完成的標準

三項都做到才算完成：

1. **`npm run build` 通過**，包含型別檢查。
2. **實際在瀏覽器操作過**：用 `public/samples/` 的測試檔走一遍這次改到的功能，確認結果正確，console 沒有錯誤。只有建置通過或只讀過程式碼都不算。
3. **更新 `docs/PROGRESS.md`**，寫下：
   - 完成了 SPEC 的哪些編號，並在 `docs/SPEC.md` 打勾
   - 在瀏覽器做了哪些操作、看到什麼結果
   - 遇到的問題和解法、AI 在這一步的用法（交件文件會用到）
   - 還沒解決的問題

沒做到或沒驗證的部分要直接寫明，不要打勾。
