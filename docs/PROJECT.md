# 專案描述

## 這是什麼

一個在瀏覽器裡開啟和編輯 BIM 模型的工具。載入 IFC 建築模型後，可以單獨調整每一面牆、每一片樓板，加入其他 3D 物件，再把結果存成一個檔案，下次開啟時完整還原。

不需要安裝軟體，也沒有後端。線上版：<https://timyfang.github.io/bim-viewer/>

## 主要功能

題目的三項核心能力：

| 核心能力 | 做到的事 |
|---|---|
| 載入 | 開啟 IFC 模型，顯示進度，自動對準整個模型。可以加入多個 GLB 或 glTF 物件 |
| 互動 | 點選單一構件，移動、旋轉、縮放。也可以隱藏物件、輸入準確的數值，以及復原和重做 |
| 保存 | 整個場景存成一個專案檔，包含原始模型。`Ctrl+S` 直接覆寫同一個檔案 |

每一項的完成狀況在 [README](../README.md#功能實現狀況)。

## 設計原則

- **沒有後端**：檔案只在使用者的電腦上處理，不會上傳。
- **一個檔案就能還原**：專案檔包含原始的 IFC 和 GLB，不需要另外保存模型。
- **失敗時不破壞現有內容**：載入和開啟都先完整解析，成功後才動到場景。

## 開發階段

從 2026 年 12 月 15 日開始，12 月 16 日完成所有功能。每個階段都先驗證，確認後才進入下一個。

| 階段 | 內容 |
|---|---|
| 1. 定規格 | 寫下技術決定、完成標準和驗收清單，不寫程式 |
| 2. 核心功能 | 依序完成 3D 場景、IFC 載入、選取與變換、GLB 物件、專案存檔 |
| 3. 第 1 次程式碼審查 | 14 項發現，修正 12 項 |
| 4. 改善操作 | 上一步和下一步、縮放拉桿、物件清單、座標輸入、範例模型、自動測試 |
| 5. 部署與相容性 | 部署到 GitHub Pages，在 Chromium 90、Chrome 和 Edge 走完整流程 |
| 6. 第 2 次程式碼審查 | 12 項發現，全部修正 |
| 7. 黑箱測試 | 13 項觀察，修正 7 項，新增重設視角、操作說明和角度輸入 |
| 8. 交件 | 整理文件、打包，在全新的資料夾、Windows 和 Edge 90 驗證 |

以下是技術細節。

## 架構

React 只負責介面。3D 場景由 `Viewer` 管理，不依賴 React。耗時的工作放在 Web Worker。

```mermaid
flowchart TB
  subgraph main["主執行緒"]
    App["App.tsx<br/>介面與流程"]
    Viewer["Viewer<br/>場景、相機、繪製"]
    Editor["ObjectEditor<br/>點選與控制桿"]
    Project["project/<br/>打包、驗證、讀寫檔案"]
    Glb["glb/<br/>GLTFLoader"]
  end
  subgraph workers["Web Worker"]
    IfcWorker["ifc.worker<br/>web-ifc（WASM）"]
    ZipWorker["zip.worker<br/>fflate"]
  end
  App --> Viewer
  Viewer --> Editor
  App --> Project
  App --> Glb
  App --> IfcWorker
  Project --> IfcWorker
  Project --> Glb
  Project --> ZipWorker
```

| 位置 | 內容 |
|---|---|
| `src/App.tsx` | 介面，以及載入、儲存、開啟的流程 |
| `src/sampleScene.ts` | 「載入範例模型」的檔案、擺放位置和視角 |
| `src/ObjectPanel.tsx` | 左側的物件清單。只建立看得到的幾列，上萬個構件也不會變慢 |
| `src/SelectionToolbar.tsx` | 選取物件後的工具列，包含座標、角度和大小的輸入欄 |
| `src/viewer/Viewer.ts` | 場景、相機、格線、繪製，加入和移除物件，上一步和下一步，重設視角，場景的快照與還原 |
| `src/viewer/ObjectEditor.ts` | 點選、高亮、移動旋轉縮放的控制桿、拉桿縮放、鍵盤操作 |
| `src/ifc/` | 在 Worker 裡解析 IFC，再建立 three.js 物件 |
| `src/glb/` | 載入 GLB / glTF，檢查外部檔案，管理共用的幾何和貼圖 |
| `src/project/` | 專案檔的格式、驗證、壓縮和讀寫 |
| `tests/` | 自動測試，以及代替 WebGL 和瀏覽器介面的部分 |

### 場景的結構

- **IFC 構件**：每個構件是一個 `Group`，原點在構件自己的中心，所以旋轉和縮放都以中心為準。同顏色的構件共用材質。
- **GLB 物件**：每個物件是一個 `Group`，原點在模型底部的中心，所以縮放後仍然貼著地面。同一個模型加入多次時，共用幾何和貼圖。
- **座標**：場景採用 three.js 慣例，Y 軸朝上，單位是公尺。介面顯示和輸入的座標、角度和各方向的大小則是 IFC 的座標系，Z 軸朝上，由 `src/viewer/coordinates.ts` 轉換。控制桿的顏色也配合 IFC，紅、綠、藍是 X、Y、Z。
- **上一步和下一步**：每個步驟只記錄受影響的物件和它另一邊的位置、旋轉、縮放、是否隱藏，不複製整個場景。復原和重做都是把記錄的狀態和目前的狀態交換，所以共用同一段程式。移出場景的 GLB 物件會先保留，直到相關步驟清空才釋放。最多保留 100 步和最近刪除的 10 個模型，避免記憶體一直增加。
- **繪製**：只在畫面有變動時繪製，沒有操作時不會繪製任何畫格。

## 資料流程

### 載入 IFC

```mermaid
flowchart LR
  A["選擇或拖放 .ifc"] --> B["檢查檔頭和檔尾"]
  B --> C["web-ifc 解析"]
  C --> D["排除開口和空間類物件"]
  D --> E["合併幾何，改成相對於構件中心"]
  E --> F["建立 Group 並放進場景"]
  F --> G["調整相機和格線"]
```

檢查檔頭到合併幾何都在 Worker 裡執行，期間持續回報進度。每次載入都使用新的 Worker，結束後就關閉，WASM 的記憶體會一併釋放。

### 儲存與開啟

```mermaid
flowchart LR
  subgraph save["儲存"]
    S1["場景快照"] --> S2["project.json 和原始檔"] --> S3["在 Worker 壓縮"] --> S4["覆寫檔案或下載"]
  end
  subgraph open["開啟"]
    O1["解壓縮並檢查 CRC"] --> O2["驗證 project.json"] --> O3["解析 IFC 和 GLB"] --> O4["確認構件一一對應"] --> O5["取代場景"]
  end
```

開啟時，前面任何一步失敗都會顯示原因，原有的場景不受影響。

## 專案檔格式

專案檔是一個 zip：

```
project.json            各物件的變換、是否隱藏，以及相機視角
ifc/<原始檔名>.ifc
glb/<編號>/<原始檔名>     .glb，或 .gltf 加上它的 .bin 和貼圖
```

以下是實際存檔的內容，`elements` 共有 11 筆，這裡只節錄第一筆：

```json
{
  "format": "bim-viewer-project",
  "version": 2,
  "ifc": {
    "file": "ifc/Building-Architecture.ifc",
    "elements": [
      {
        "expressId": 319,
        "position": [5.800000151377546, -0.424346, -5.9999999999999964],
        "rotation": [0, 0, 0, 1],
        "scale": [1, 1, 1]
      }
    ]
  },
  "glbAssets": [{ "files": ["glb/1/BasePalmTree01.glb"] }],
  "glbObjects": [
    {
      "asset": 0,
      "position": [0.2, -0.25, -6.5],
      "rotation": [0, 0, 0, 1],
      "scale": [0.3, 0.3, 0.3]
    }
  ],
  "camera": {
    "position": [-4.799999999999996, 7.800000000000001, 4.4999999999999964],
    "target": [4.2, 2.3, -6],
    "clip": [0.1152259461665463, 2000]
  }
}
```

- `expressId` 是構件在 IFC 檔案裡的編號。原始 IFC 就在同一個 zip 裡，所以編號不會改變。
- `position` 和 `rotation` 使用 three.js 的座標系，Y 軸朝上。
- `rotation` 是四元數 xyzw。
- `glbObjects` 的 `asset` 是 `glbAssets` 的索引，同一個模型放多份時只存一次檔案。
- 隱藏的物件會多一個 `"hidden": true`。顯示中的物件和較早存的檔案沒有這個欄位，所以格式仍是第 2 版。
- `clip` 是相機的可視距離範圍。較早存的檔案沒有這個欄位，開啟時會重新計算。

### 為什麼升到第 2 版

第 1 版的 GLB 物件以模型中心為原點，`position` 記錄的是中心位置。這樣縮小站在地面上的物件時，它會浮在空中。

後來把原點改到模型底部的中心，`position` 的意義跟著改變。如果不處理，第 1 版的檔案打開後，GLB 物件會往上移動半個高度。因此格式升到第 2 版，開啟第 1 版的檔案時會自動換算。用修改前存的專案檔驗證，座標誤差是 0，畫面沒有任何差異。
