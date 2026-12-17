# BIM 3D 檢視器

**線上 Demo：<https://timyfang.github.io/bim-viewer/>**

用電腦版的 Chrome 或 Edge 開啟，按畫面中央的「載入範例模型」就能開始，不需要安裝。範例約 13 MB，第一次下載需要一點時間。原始碼在 <https://github.com/timyfang/bim-viewer>。

純瀏覽器端的 BIM 3D 檢視器。載入 IFC 模型後，可以選取個別構件並移動、旋轉、縮放，也可以加入 GLB 物件，最後把整個場景存成一個專案檔，下次開啟時完整還原。所有運算都在瀏覽器完成，沒有後端。

![左側是物件清單，隱藏了一片屋頂，並選取一面牆，下方顯示它的座標，右上角標示有未儲存的變更](docs/images/screenshot.jpg)

## 交件內容

| 交件規範 | 位置 |
|---|---|
| 可執行的專案原始碼 | 這個資料夾，壓縮檔已經包含測試用的 IFC 和 GLB |
| 啟動指令 | [快速開始](#快速開始) |
| 功能實現狀況 | [功能實現狀況](#功能實現狀況) |
| 已知限制 | [已知限制](#已知限制) |
| 技術選擇理由 | [技術選擇理由](#技術選擇理由) |
| 開發專案描述 | [docs/PROJECT.md](docs/PROJECT.md) |
| 如何使用 AI 工具輔助開發 | [docs/AI-USAGE.md](docs/AI-USAGE.md) |
| 主要挑戰與解決方案 | [docs/CHALLENGES.md](docs/CHALLENGES.md) |

看完這份 README 和上面三份文件就足夠了。其他文件是開發過程的紀錄，[列在最後](#參考資料)。

## 快速開始

需要 Node.js 20.19 以上的 20.x，或 22.12 以上。

```bash
npm install && npm run dev
```

接著用 Chrome 開啟 <http://localhost:5173>，按畫面中央的「載入範例模型」，就會載入題目指定的 IFC 和 GLB，不需要自己找檔案。

- Windows 請在命令提示字元（cmd）執行。內建的 PowerShell 5.1 不支援 `&&`，要分成兩行執行。
- 安裝時如果出現 `fsevents` 的 install-scripts 提示，可以忽略，不影響使用。

## 功能實現狀況

題目要求的功能**全部完成**，另外多做了一些讓它更好用的功能。

### 題目要求

| 功能 | 狀態 | 說明 |
|---|---|---|
| 載入 IFC | 完成 | 選擇檔案或拖放，顯示進度，完成後自動調整視角 |
| 視角控制 | 完成 | 旋轉、平移、縮放 |
| 選取構件 | 完成 | 點一下只選取那個構件，並高亮顯示 |
| 移動、旋轉、縮放構件 | 完成 | 拖曳控制桿，旋轉中心在構件自己的中心 |
| 加入 GLB / glTF 物件 | 完成 | 操作方式和構件相同，可以刪除 |
| 儲存和開啟專案 | 完成 | 存成一個檔案，開啟後完整還原。支援 `Ctrl+S` |
| 純 Web、沒有後端、使用 React | 完成 | 所有運算都在瀏覽器完成 |
| 支援 Chrome / Edge 90+ | 完成 | 在 Chromium 90、Chrome 159 和 Edge 159 走過完整流程。Edge 90 沒有實測，見[已知限制](#已知限制) |

### 額外完成

| 功能 | 說明 |
|---|---|
| 上一步、下一步 | 可以復原和重做所有編輯，最多 100 步 |
| 物件清單 | 列出所有物件，可以選取、隱藏和顯示 |
| 準確的數值 | 座標、角度和大小都可以直接輸入 |
| 縮放拉桿 | 等比例調整大小 |
| 重設視角、操作說明 | 在畫面右上角，不用看文件也能上手 |
| 未儲存的標示和提醒 | 離開頁面、換模型或開啟專案前會先提醒 |
| 錯誤處理 | 檔案損壞或缺少貼圖時說明原因，原有的場景不受影響 |
| 載入範例模型 | 按一下就能開始試用 |
| 自動測試 | 68 項，每次推送都會執行 |
| 線上 Demo | 推送後自動測試、建置和部署 |

完整的驗收清單有 67 項，每一項都標明是題目要求還是額外補充，見 [docs/SPEC.md](docs/SPEC.md)。

## 已知限制

### 主要限制

- **沒有在 Windows 上測試過**。瀏覽器的測試都在 macOS 上進行，Chrome 和 Edge 都有測。
- **Edge 90 沒有實測**，因為找不到官方提供的版本。它和 Chrome 90 使用相同的 Chromium 核心，Chromium 90 已經測過。
- **構件很多時，轉動視角不夠流暢**。14,000 個構件約每秒 26 格（Apple M4）。
- **一個專案只能有一個 IFC**。再載入另一個會取代原本的，GLB 物件則可以有很多個。
- **IFC 構件不能刪除，也不能查看屬性或匯出成新的 IFC**。題目沒有要求，可以改用隱藏。
- **瀏覽器不支援直接寫入檔案時，會改為下載**。網頁無法得知下載是否完成或被取消，所以取消下載後直接關閉頁面，不會再提醒。

### 細節

**顯示**

- 沒有硬體加速時，地面的格線會缺一部分，其他顯示正常。新舊版本都一樣。
- 顯示卡重置後，有 GLB 的畫面會和原本略有不同，實測約 2% 的像素有差異。重新整理頁面即可，重新整理前請先存檔。
- 顏色相同的構件相鄰時不容易分辨，例如白牆上的白窗。

**模型**

- 模型引用不同資料夾裡的同名檔案時無法載入，請改用 `.glb`。
- 不支援 KTX2 貼圖，動畫不會播放。Meshopt 壓縮已經接上解碼器，但沒有檔案可以測試。

**編輯**

- 載入 IFC 或開啟專案後，之前的步驟就不能再復原或重做。步驟不會存進專案檔。
- 最多保留 100 步，以及最近刪除的 10 個模型。超過時，最早的步驟就不能再復原。
- 座標是 IFC 構件中心的位置，GLB 物件則是底部的中心，不是 IFC 檔案裡記錄的構件起點。可以輸入的範圍是正負一千萬公尺。
- 拉桿的縮放範圍是原始大小的 10% 到 1000%。輸入百分比或用物件上的控制桿，範圍是 1% 到 10000%。X、Y、Z 的大小以物件自己的方向為準，會跟著物件旋轉。
- 角度依照 X、Y、Z 的順序旋轉。同一個方向有兩種寫法時，顯示角度較小的，所以三個軸都輸入很大的角度時，數字可能改變，但方向相同。
- 兩個人同時操作滑鼠時，例如遠端協助，拖曳可能會提前結束，再拖一次即可。

**開發**

- `npm run dev` 不會轉換成舊版瀏覽器的語法。要在舊版瀏覽器測試，請用 `npm run build` 加 `npm run preview`。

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

- **web-ifc 固定在 0.0.77，不是最新版**。0.0.78 起的建置設定啟用了 WASM SIMD（Chrome 91+）和原生例外處理（Chrome 95+），不符合題目的 Chrome 90+ 要求。
- **自動測試沒有另外安裝套件**，用 Node 內建的測試工具，由 Vite 編譯。測試執行的是真正的 `Viewer` 和 three.js 控制元件，只替換 Node 沒有的 WebGL 和瀏覽器介面。
- **套件版本全部鎖定**，不使用 `^`。選用時避開發布不到一週的版本，並檢查過漏洞、簽章和安裝腳本。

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

## 測試檔

交件的壓縮檔已經包含測試檔，放在 `public/samples/`。它們不在 Git 裡，如果是從 Git 取得原始碼，請執行 `npm run samples`，會從下表的來源下載並核對內容。

| 檔案 | 用途 | 下載位置 | 授權 |
|---|---|---|---|
| `Building-Architecture.ifc` | 題目指定的 IFC | [buildingSMART/Certification-datasets](https://github.com/buildingSMART/Certification-datasets/blob/main/IFC%204.0.2.1%20(IFC%204%20ADD2%20TC1)/Simple-Scene/Building-Architecture.ifc) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，(C) buildingSMART International Ltd. |
| `wall-with-opening-and-window.ifc` | 補充測試牆面開口和窗 | [同一個 repo](https://github.com/buildingSMART/Certification-datasets/blob/main/IFC%204.0.2.1%20(IFC%204%20ADD2%20TC1)/ISO%20Spec%20-%20ReferenceView_V1.2/wall-with-opening-and-window.ifc) | 同上 |
| `BasePalmTree01.glb` | 題目指定的 GLB | [opensource3dassets.com](https://www.opensource3dassets.com/en/gallery?avatar=basepalmtree01) | [CC0](https://github.com/ToxSam/cc0-models-Polygonal-Mind)，作者 Polygonal Mind |

三個檔案都沒有修改過。

題目附的 IFC 連結已經失效（404）。該 repo 從 `Sample-Test-Files` 改名為 `Certification-datasets`，資料夾也搬動過，上表是新位置。搬動前後的兩個版本內容不完全相同，但帶幾何的構件種類和數量一樣。

## 其他指令

| 指令 | 用途 |
|---|---|
| `npm run build` | 型別檢查和正式建置，輸出到 `dist/` |
| `npm run preview` | 在本機預覽建置結果，網址是 <http://localhost:4173/bim-viewer/> |
| `npm run samples` | 下載測試檔到 `public/samples/` |
| `npm test` | 執行自動測試，涵蓋復原、重做、拖曳控制桿、重設視角、專案檔和數值輸入 |
| `npm run test:browser -- <瀏覽器執行檔>` | 建置後，在指定的瀏覽器自動走一遍完整流程 |

## 參考資料

以下是開發過程的紀錄，想深入了解時再看，**不看也不影響了解這個專案**。

| 文件 | 內容 |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | 驗收清單 |
| [docs/PROGRESS.md](docs/PROGRESS.md) | 每個階段的開發和驗證紀錄 |
| [docs/reviews/](docs/reviews/) | 兩次程式碼審查和一次黑箱測試，逐條的驗證結果 |
| [AGENTS.md](AGENTS.md) | 給 AI 工具的開發規範，[CLAUDE.md](CLAUDE.md) 只是匯入它 |
