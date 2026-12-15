import { Quaternion, Vector3, type Group } from 'three'
import type { GlbAsset } from '../glb/glbAsset'
import { createIfcModel, type IfcElementInfo } from '../ifc/ifcModel'
import { loadIfc } from '../ifc/loadIfc'
import type { IfcProgress } from '../ifc/types'
import type { SourceFile } from '../sourceFile'
import type { RestorableScene, SceneSnapshot, Transform } from '../viewer/sceneSnapshot'
import { FORMAT, MANIFEST_PATH, parseManifest, VERSION, type ProjectManifest } from './manifest'
import { unzip, zip } from './zip'
import type { ZipEntries } from './zip.worker'

/** 把場景打包成 zip：project.json 加上原始的 IFC 和 GLB 檔。 */
export function packProject({ ifc, glbObjects, camera }: SceneSnapshot): Promise<ArrayBuffer> {
  const entries: ZipEntries = {}
  const addFile = (path: string, data: ArrayBuffer) => {
    entries[path] = data
    return path
  }

  // 只打包場景裡還在使用的模型。
  const assets = [...new Set(glbObjects.map(({ asset }) => asset))]
  const manifest: ProjectManifest = {
    format: FORMAT,
    version: VERSION,
    ifc: ifc && {
      file: addFile(`ifc/${ifc.source.name}`, ifc.source.data),
      elements: ifc.elements,
    },
    glbAssets: assets.map(({ files }, index) => ({
      // 不同模型可能有同名的檔案，各自放一個資料夾。
      files: files.map(({ name, data }) => addFile(`glb/${index + 1}/${name}`, data)),
    })),
    glbObjects: glbObjects.map(({ asset, ...state }) => ({
      asset: assets.indexOf(asset),
      ...state,
    })),
    camera,
  }
  const json = new TextEncoder().encode(JSON.stringify(manifest, null, 2))
  return zip({ [MANIFEST_PATH]: json.buffer, ...entries })
}

export interface OpenedScene {
  scene: RestorableScene
  /** scene.ifc 解析後的模型。 */
  ifcModel: Group | null
}

/**
 * 讀取專案檔並載入裡面所有模型，但不動到場景。
 * 失敗時 Error 的訊息可以直接顯示給使用者。
 */
export async function openProject(
  data: ArrayBuffer,
  onIfcProgress: (progress: IfcProgress) => void,
): Promise<OpenedScene> {
  const entries = await unzip(data)
  if (!(MANIFEST_PATH in entries)) throw new Error('這不是 BIM 檢視器的專案檔。')
  const manifest = parseManifest(new TextDecoder().decode(entries[MANIFEST_PATH]))

  const getFile = (path: string): SourceFile => {
    if (!(path in entries)) throw new Error(`專案檔裡缺少 ${path}。`)
    return { name: path.slice(path.lastIndexOf('/') + 1), data: entries[path] }
  }
  // 先確認檔案都在，再開始耗時的解析。
  const ifcSource = manifest.ifc && getFile(manifest.ifc.file)
  const assetFiles = manifest.glbAssets.map(({ files }) => files.map(getFile))

  const ifcModel = ifcSource && createIfcModel(await loadIfc(ifcSource, onIfcProgress))
  if (manifest.ifc && ifcModel) assertSameElements(ifcModel, manifest.ifc.elements)
  const assets: GlbAsset[] = []
  if (assetFiles.length > 0) {
    const { parseGlb } = await import('../glb/loadGlb')
    for (const files of assetFiles) assets.push(await parseGlb(files))
  }

  return {
    ifcModel,
    scene: {
      ifc: manifest.ifc && ifcSource && { source: ifcSource, elements: manifest.ifc.elements },
      glbObjects: manifest.glbObjects.map(({ asset, ...state }) => ({
        asset: assets[asset],
        ...(manifest.version === 1 ? moveOriginToBottom(state, assets[asset]) : state),
      })),
      camera: manifest.camera,
    },
  }
}

/** 專案檔記錄的構件要和 IFC 模型一一對應，否則有些構件會無聲地回到原位。 */
function assertSameElements(ifcModel: Group, elements: { expressId: number }[]) {
  const recorded = new Set(elements.map(({ expressId }) => expressId))
  const isSame =
    elements.length === ifcModel.children.length &&
    ifcModel.children.every((element) =>
      recorded.has((element.userData as IfcElementInfo).expressId),
    )
  if (!isSame) throw new Error('專案檔記錄的構件和 IFC 模型不一致，檔案可能已損壞。')
}

/** 第 1 版專案檔記錄的是物件中心的位置，換算成底部中心，物件才會留在原地。 */
function moveOriginToBottom(transform: Transform, { bounds }: GlbAsset): Transform {
  const offset = new Vector3(0, -bounds.getSize(new Vector3()).y / 2, 0)
    .multiply(new Vector3().fromArray(transform.scale))
    .applyQuaternion(new Quaternion().fromArray(transform.rotation))
  const position = new Vector3().fromArray(transform.position).add(offset).toArray()
  return { ...transform, position }
}
