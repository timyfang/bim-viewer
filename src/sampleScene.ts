import { Box3, Vector3 } from 'three'
import { createIfcModel } from './ifc/ifcModel'
import { loadIfc } from './ifc/loadIfc'
import type { IfcProgress } from './ifc/types'
import type { OpenedScene } from './project/projectFile'
import type { SourceFile } from './sourceFile'
import type { ObjectState } from './viewer/sceneSnapshot'

const IFC_NAME = 'Building-Architecture.ifc'
const GLB_NAME = 'BasePalmTree01.glb'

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
  onFile: (fileName: string) => void,
  onIfcProgress: (fileName: string, progress: IfcProgress) => void,
): Promise<OpenedScene> {
  onFile(IFC_NAME)
  const ifcSource = await download(IFC_NAME)
  const elements = await loadIfc(ifcSource, (progress) => onIfcProgress(IFC_NAME, progress))

  onFile(GLB_NAME)
  const { parseGlb } = await import('./glb/loadGlb')
  const tree = await parseGlb([await download(GLB_NAME)])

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

async function download(name: string): Promise<SourceFile> {
  const response = await fetch(`${import.meta.env.BASE_URL}samples/${name}`).catch((error) => {
    console.error(error)
    throw new Error(`無法下載 ${name}，請確認伺服器還在執行。`)
  })
  // 檔案不存在時，Vite 的伺服器會回傳首頁的 HTML，狀態碼仍然是 200。
  const isMissing = !response.ok || response.headers.get('content-type')?.includes('text/html')
  if (isMissing) {
    throw new Error(`找不到 ${name}。請依照 README 的「測試檔」下載，放到 public/samples。`)
  }
  return { name, data: await response.arrayBuffer() }
}
