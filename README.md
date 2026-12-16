# BIM 3D 檢視器

**線上 Demo：<https://timyfang.github.io/bim-viewer/>**

用電腦版的 Chrome 或 Edge 開啟，按畫面中央的「載入範例模型」就能開始，不需要安裝。範例約 13 MB，第一次下載需要一點時間。原始碼在 <https://github.com/timyfang/bim-viewer>。

純瀏覽器端的 BIM 3D 檢視器。載入 IFC 模型後，可以選取個別構件並移動、旋轉、縮放，也可以加入 GLB 物件，最後把整個場景存成一個專案檔，下次開啟時完整還原。所有運算都在瀏覽器完成，沒有後端。

![左側是物件清單，隱藏了一片屋頂，並選取一面牆，下方顯示它的座標，右上角標示有未儲存的變更](docs/images/screenshot.jpg)

## 交件內容

| 交件規範 | 位置 |
|---|---|
| 1. 可執行的專案原始碼 | 這個資料夾，壓縮檔已經包含測試用的 IFC 和 GLB |
| 2. 啟動指令 | `npm install && npm run dev`，見[快速開始](#快速開始) |
| 3. 功能實現狀況、已知限制、技術選擇理由 | 這份文件的[功能完成狀態](#功能完成狀態)、[已知限制](#已知限制)、[技術選擇理由](#技術選擇理由) |
| 4. 開發專案描述 | [docs/PROJECT.md](docs/PROJECT.md) |
| 5. 如何使用 AI 工具輔助開發 | [docs/AI-USAGE.md](docs/AI-USAGE.md) |
| 6. 主要挑戰與解決方案 | [docs/CHALLENGES.md](docs/CHALLENGES.md) |

## 快速開始

需要 Node.js 20.19 以上的 20.x，或 22.12 以上。

```bash
npm install && npm run dev
```

Windows 請在命令提示字元（cmd）執行。內建的 PowerShell 5.1 不支援 `&&`，要分成兩行執行。

安裝時如果出現 `fsevents` 的 install-scripts 提示，可以忽略，不影響使用。

接著用 Chrome 開啟 <http://localhost:5173>，按畫面中央的「載入範例模型」，就會載入題目指定的 IFC 和 GLB，不需要自己找檔案。

| 指令 | 用途 |
|---|---|
| `npm run dev` | 啟動開發伺服器 |
| `npm run build` | 型別檢查和正式建置，輸出到 `dist/` |
| `npm run preview` | 在本機預覽建置結果，網址是 <http://localhost:4173/bim-viewer/> |
| `npm run samples` | 下載測試檔到 `public/samples/` |
| `npm test` | 執行自動測試，涵蓋復原、重做、拖曳控制桿、重設視角、專案檔和數值輸入 |
| `npm run test:browser -- <瀏覽器執行檔>` | 建置後，在指定的瀏覽器自動走一遍完整流程 |

## 測試檔

交件的壓縮檔已經包含測試檔，放在 `public/samples/`。它們不在 Git 裡，如果是從 Git 取得原始碼，請執行 `npm run samples`，會從下表的來源下載並核對內容。

| 檔案 | 用途 | 下載位置 | 授權 |
|---|---|---|---|
| `Building-Architecture.ifc` | 題目指定的 IFC | [buildingSMART/Certification-datasets](https://github.com/buildingSMART/Certification-datasets/blob/main/IFC%204.0.2.1%20(IFC%204%20ADD2%20TC1)/Simple-Scene/Building-Architecture.ifc) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，(C) buildingSMART International Ltd. |
| `wall-with-opening-and-window.ifc` | 補充測試牆面開口和窗 | [同一個 repo](https://github.com/buildingSMART/Certification-datasets/blob/main/IFC%204.0.2.1%20(IFC%204%20ADD2%20TC1)/ISO%20Spec%20-%20ReferenceView_V1.2/wall-with-opening-and-window.ifc) | 同上 |
| `BasePalmTree01.glb` | 題目指定的 GLB | [opensource3dassets.com](https://www.opensource3dassets.com/en/gallery?avatar=basepalmtree01) | [CC0](https://github.com/ToxSam/cc0-models-Polygonal-Mind)，作者 Polygonal Mind |

三個檔案都沒有修改過。

## 操作說明

畫面右上角的「操作說明」也有常用的操作和快捷鍵。

| 操作 | 方式 |
|---|---|
| 載入範例 | 在空白畫面按「載入範例模型」 |
| 載入 IFC | 按「開啟 IFC」，或把 `.ifc` 拖進畫面 |
| 加入 GLB | 按「加入 GLB」，或把 `.glb`、`.gltf` 拖進畫面。`.gltf` 要和它的 `.bin`、貼圖一起選取 |
| 旋轉視角 | 左鍵拖曳 |
| 平移視角 | 右鍵拖曳，或按住 `Ctrl`、`Cmd` 或 `Shift` 用左鍵拖曳 |
| 縮放視角 | 滾輪，朝游標位置縮放 |
| 重設視角 | 按右上角的「重設視角」，回到載入模型或開啟專案當時的視角 |
| 選取物件 | 點一下物件，或在左側清單點它的名稱。物件不在畫面裡時，從清單選取會移動視角 |
| 隱藏、顯示物件 | 按清單右側的眼睛圖示。例如隱藏屋頂，就能看到室內 |
| 刪除 GLB 物件 | 按清單的垃圾桶圖示，或選取後按「刪除」。IFC 構件不能刪除 |
| 收合物件清單 | 點左側的「物件」標題，再點一次展開 |
| 移動、旋轉物件 | 選取後，用畫面下方的按鈕切換，再拖曳控制桿 |
| 移到準確的位置 | 按「移動」，在 X、Y、Z 欄位輸入數字後按 `Enter`。單位是公尺，Z 是高度 |
| 轉到準確的角度 | 按「旋轉」，在 X、Y、Z 欄位輸入角度。水平轉動是改變 Z |
| 縮放物件 | 按「縮放」，拖動拉桿或輸入百分比來等比例調整。只想改變一個方向時，在 X、Y、Z 欄位輸入，或拖曳物件上的控制桿 |
| 復原、重做 | 按「上一步」或「下一步」，每次一個步驟 |
| 開啟專案 | 按「開啟專案」，或把專案的 `.zip` 拖進畫面 |

| 快捷鍵 | 功能 |
|---|---|
| `Ctrl+S`（macOS 是 `Cmd+S`） | 儲存專案。第一次選擇位置，之後直接覆寫同一個檔案 |
| `Ctrl+Z`（macOS 是 `Cmd+Z`） | 上一步。可以復原移動、旋轉、縮放、隱藏，以及加入和刪除 GLB 物件 |
| `Ctrl+Y`（macOS 是 `Cmd+Y`） | 下一步，重做剛才復原的步驟。`Ctrl+Shift+Z`、`Cmd+Shift+Z` 也可以 |
| `Esc` | 取消選取 |
| `Delete` 或 `Backspace` | 刪除選取的 GLB 物件。IFC 構件不能刪除 |

有未儲存的變更時，右上角會標示。關閉頁面、開啟另一個專案或載入新的 IFC 之前都會先提醒。

## 功能完成狀態

編號對應 [docs/SPEC.md](docs/SPEC.md)，每一項的驗證過程記在 [docs/PROGRESS.md](docs/PROGRESS.md)。

| 題目要求 | SPEC 編號 | 狀態 |
|---|---|---|
| 載入 IFC：上傳、幾何呈現、進度、自動調整視角、錯誤處理 | A1–A7 | 完成 |
| 載入範例模型按鈕 | A8 | 完成 |
| 視角控制：旋轉、平移、縮放 | B1–B3 | 完成 |
| 點選個別構件並高亮 | B4–B7 | 完成 |
| 物件清單、隱藏和顯示 | B8–B9 | 完成 |
| 重設視角、畫面上的操作說明 | B10–B11 | 完成 |
| 移動、旋轉、縮放構件 | C1–C5 | 完成 |
| 上一步、下一步 | C6–C7、C11–C12 | 完成 |
| 縮放拉桿 | C8 | 完成 |
| 輸入座標、角度和各方向的大小 | C9、C13–C14 | 完成 |
| 拖曳控制桿的穩定性 | C10 | 完成 |
| GLB / glTF：載入、操作、刪除 | D1–D7 | 完成 |
| 儲存、開啟專案與 `Ctrl+S` | E1–E9 | 完成 |
| 未儲存變更的提醒和標示 | E10–E12 | 完成 |
| 純 Web、不需要後端、使用 React | F1–F2 | 完成 |
| 自動測試 | F4 | 完成 |
| 線上 Demo | G11 | 完成 |
| 支援 Chrome / Edge 90+ | F3 | 完成，在 Chromium 90、Chrome 159 和 Edge 159 實測 |

## 已知限制

### 瀏覽器

| 瀏覽器 | 狀況 |
|---|---|
| Chrome 156（Claude 桌面版內建瀏覽器） | 主要的測試環境。系統的選檔視窗和離開提醒視窗在這裡無法操作，改在一般的 Chrome 測試 |
| 一般的 Chrome | 實測選擇位置儲存、直接覆寫（E8）和離開提醒（E10），都正常 |
| Chromium 90.0.4430、Chrome 159、Edge 159 | 用 `npm run test:browser` 走完整流程，16 個步驟都通過，console 沒有錯誤 |
| Edge 90 | 沒有實測，找不到官方提供的版本。它和 Chrome 90 使用相同的 Chromium 核心 |

- 沒有硬體加速時，地面的格線會缺一部分，其他顯示正常。新舊版本都一樣。
- 建置目標只影響 `npm run build`。`npm run dev` 不會轉換語法，舊版瀏覽器請用 `npm run build` 加 `npm run preview`。
- **web-ifc 固定在 0.0.77，不是最新版**。0.0.78 起的建置設定啟用了 WASM SIMD（Chrome 91+）和原生例外處理（Chrome 95+），不符合題目的 Chrome 90+ 要求。

### 題目的 IFC 連結

題目附的連結已經失效（404）。該 repo 從 `Sample-Test-Files` 改名為 `Certification-datasets`，資料夾也搬動過，新位置見上方的測試檔表格。搬動前後的兩個版本內容不完全相同，但帶幾何的構件種類和數量一樣。

### 儲存

- 瀏覽器不支援直接寫入檔案，或不是用 https、localhost 開啟時，會改為下載。**網頁無法得知下載是否完成或被取消**，所以取消下載後直接關閉頁面不會再提醒。

### 上一步和下一步

- 載入 IFC 或開啟專案後，之前的步驟就不能再復原或重做。步驟不會存進專案檔。
- 按了上一步之後再做新的編輯，原本可以重做的步驟就會消失。
- 最多保留 100 步，以及最近刪除的 10 個模型。超過時，最早的步驟就不能再復原。

### 拖曳控制桿

- 拖曳途中如果收到「沒有按住按鍵」的滑鼠移動，會當成已經放開，提前結束拖曳。一般使用不會遇到，遠端協助等兩個人同時操作滑鼠時才會發生。視角不會跟著轉動，再拖一次即可。

### 模型

- 座標是 IFC 構件中心的位置，GLB 物件則是底部的中心，不是 IFC 檔案裡記錄的構件起點。可以輸入的範圍是正負一千萬公尺，超過時會恢復原本的數值。
- 拉桿的縮放範圍是原始大小的 10% 到 1000%。輸入百分比或用物件上的控制桿，範圍是 1% 到 10000%。X、Y、Z 的大小以物件自己的方向為準，會跟著物件旋轉。
- 角度依照 X、Y、Z 的順序旋轉。同一個方向有兩種寫法時，顯示角度較小的，所以三個軸都輸入很大的角度時，數字可能改變，但方向相同。
- 模型引用不同資料夾裡的同名檔案時無法載入，請改用 `.glb`。
- 不支援 KTX2 貼圖，動畫不會播放。Meshopt 壓縮已經接上解碼器，但沒有檔案可以測試。
- 構件很多時，轉動視角不夠流暢：14,000 個構件約每秒 26 格（Apple M4）。
- **顯示卡重置後，有 GLB 的畫面會和原本略有不同**，實測約 2% 的像素有差異。重新整理頁面即可，重新整理前請先存檔。
- 顏色相同的構件相鄰時不容易分辨，例如白牆上的白窗。

## 技術選擇理由

| 技術 | 理由 |
|---|---|
| React | 題目指定。只負責介面，3D 場景由獨立的 `Viewer` 類別管理 |
| TypeScript | `lib` 設為 Chrome 90 支援的 ES2021，誤用較新的 JavaScript API 時，型別檢查會報錯 |
| Vite | `build.target` 可以直接指定 Chrome 90，Web Worker 的程式也會一起轉換 |
| three.js | 內建這個專案需要的 `OrbitControls`、`TransformControls` 和 `GLTFLoader` |
| web-ifc | 在瀏覽器裡用 WASM 直接解析 IFC。沒有用 web-ifc-three，因為它已經停止維護 |
| fflate | 打包專案檔。沒有其他相依套件，也沒有安裝腳本 |
| Web Worker | IFC 解析和 zip 打包都在 Worker 裡執行。載入 14,000 個構件時，主執行緒最長只停頓 0.23 秒 |
| File System Access API | `Ctrl+S` 可以直接覆寫同一個檔案，不會每次都下載新檔 |

自動測試用 Node 內建的測試工具，由 Vite 編譯，沒有另外安裝測試套件。測試執行的是真正的 `Viewer` 和 three.js 控制元件，只替換 Node 沒有的 WebGL 和瀏覽器介面。

套件版本全部鎖定，不使用 `^`。選用時避開發布不到一週的版本，並檢查過漏洞、簽章和安裝腳本。

## 其他文件

- [docs/SPEC.md](docs/SPEC.md)：驗收清單
- [docs/PROGRESS.md](docs/PROGRESS.md)：開發紀錄
- [docs/reviews/codex-review-1.md](docs/reviews/codex-review-1.md)、[codex-review-2.md](docs/reviews/codex-review-2.md)：兩次程式碼審查的驗證結果
- [docs/reviews/antigravity-test-1.md](docs/reviews/antigravity-test-1.md)：黑箱測試的驗證結果
