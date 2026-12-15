import { Box3, Vector3 } from 'three'
import { createIfcModel } from './ifc/ifcModel'
import { loadIfc } from './ifc/loadIfc'
import type { IfcProgress } from './ifc/types'
import type { OpenedScene } from './project/projectFile'
import type { SourceFile } from './sourceFile'
import type { ObjectState } from './viewer/sceneSnapshot'

interface SampleFile {
  name: string
  /** 位元組。伺服器有壓縮時，Content-Length 不是實際的大小，所以直接記在這裡。 */
  size: number
}

const IFC_FILE: SampleFile = { name: 'Building-Architecture.ifc', size: 142_325 }
const GLB_FILE: SampleFile = { name: 'BasePalmTree01.glb', size: 13_356_104 }

/** 樹的原始高度是 25 公尺，縮小成 7.6 公尺，放在房子旁邊的地面上。 */
const TREE_STATE: ObjectState = {
  position: [2.2, -1.3, -11.2],
  rotation: [0, 0, 0, 1],
  scale: [0.3, 0.3, 0.3],
}

/** 只對準房子和樹。IFC 裡的地理參考標記在 30 公尺外，一起入鏡的話房子會很小。 */
const VIEW = {
  bounds: new Box3(new Vector3(0.5, -1.3, -12.9), new Vector3(8.9, 6.3, -2.7)),
  direction: new Vector3(-11.4, 4.5, 9.8).normalize(),
}

/**
 * 依序載入兩個範例檔，組成一個場景，但不動到目前的場景。
 * 失敗時 Error 的訊息可以直接顯示給使用者。
 */
export async function loadSampleScene(
  onDownloadProgress: (fileName: string, ratio: number) => void,
  onIfcProgress: (fileName: string, progress: IfcProgress) => void,
): Promise<OpenedScene> {
  const ifcSource = await download(IFC_FILE, onDownloadProgress)
  const elements = await loadIfc(ifcSource, (progress) => onIfcProgress(IFC_FILE.name, progress))

  const glbSource = await download(GLB_FILE, onDownloadProgress)
  const { parseGlb } = await import('./glb/loadGlb')
  const tree = await parseGlb([glbSource])

  return {
    ifcModel: createIfcModel(elements),
    scene: {
      // 構件都留在原位。
      ifc: { source: ifcSource, elements: [] },
      glbObjects: [{ asset: tree, ...TREE_STATE }],
      camera: VIEW,
    },
  }
}

async function download(
  { name, size }: SampleFile,
  onProgress: (fileName: string, ratio: number) => void,
): Promise<SourceFile> {
  onProgress(name, 0)
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  let isMissing = false
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}samples/${name}`)
    // 檔案不存在時，Vite 的伺服器會回傳首頁的 HTML，狀態碼仍然是 200。
    isMissing = !response.ok || !!response.headers.get('content-type')?.includes('text/html')
    const reader = response.body!.getReader()
    while (!isMissing) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      received += value.length
      onProgress(name, Math.min(received / size, 1))
    }
  } catch (error) {
    console.error(error)
    throw new Error(`無法下載 ${name}，請檢查網路連線後再試一次。`)
  }
  if (isMissing) {
    throw new Error(`找不到 ${name}。請執行 npm run samples 下載範例檔，再重新整理頁面。`)
  }
  return { name, data: await new Blob(chunks).arrayBuffer() }
}
