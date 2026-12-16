import type { CameraView, ObjectState } from '../viewer/sceneSnapshot'

export const MANIFEST_PATH = 'project.json'
export const FORMAT = 'bim-viewer-project'
/** 第 1 版的 GLB 位置是物件中心，第 2 版改成底部中心。 */
export const VERSION = 2

/** project.json 的內容。檔案路徑都是 zip 裡的路徑。 */
export interface ProjectManifest {
  format: typeof FORMAT
  version: 1 | typeof VERSION
  ifc: { file: string; elements: ({ expressId: number } & ObjectState)[] } | null
  /** 每個模型的檔案，第一個是 .glb 或 .gltf，後面是它引用的 .bin 和貼圖。 */
  glbAssets: { files: string[] }[]
  /** asset 是 glbAssets 的索引。 */
  glbObjects: ({ asset: number } & ObjectState)[]
  camera: CameraView
}

/** 檢查格式，不符合時拋出錯誤，訊息可以直接顯示給使用者。 */
export function parseManifest(text: string): ProjectManifest {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new Error('專案檔裡的 project.json 已損壞。')
  }
  if (!isRecord(value) || value.format !== FORMAT) throw new Error('這不是 BIM 檢視器的專案檔。')
  if (value.version !== 1 && value.version !== VERSION) {
    throw new Error('這個專案檔的版本和目前的程式不相容。')
  }
  if (!isManifest(value)) throw new Error('專案檔裡的 project.json 內容不完整。')
  // 只留下認得的欄位。範例模型用其他欄位表示視角，檔案裡多出來的內容不能被當成那一種。
  const { position, target, clip } = value.camera
  return { ...value, camera: { position, target, clip } }
}

function isManifest(value: Record<string, unknown>): value is Record<string, unknown> & ProjectManifest {
  const { ifc, glbAssets, glbObjects, camera } = value
  return (
    (ifc === null || isIfc(ifc)) &&
    Array.isArray(glbAssets) &&
    glbAssets.every(isAsset) &&
    Array.isArray(glbObjects) &&
    glbObjects.every((object) => isGlbObject(object, glbAssets.length)) &&
    isCamera(camera)
  )
}

function isCamera(value: unknown): boolean {
  return (
    isRecord(value) &&
    isNumbers(value.position, 3) &&
    isNumbers(value.target, 3) &&
    (value.clip === undefined || isClip(value.clip))
  )
}

function isClip(value: unknown): boolean {
  if (!isNumbers(value, 2)) return false
  const [near, far] = value as [number, number]
  return near > 0 && far > near
}

function isIfc(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.file === 'string' &&
    Array.isArray(value.elements) &&
    value.elements.every(
      (element) => isObjectState(element) && Number.isInteger(element.expressId),
    )
  )
}

function isAsset(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.files) &&
    value.files.length > 0 &&
    value.files.every((file) => typeof file === 'string')
  )
}

function isGlbObject(value: unknown, assetCount: number): boolean {
  return (
    isObjectState(value) &&
    Number.isInteger(value.asset) &&
    (value.asset as number) >= 0 &&
    (value.asset as number) < assetCount
  )
}

function isObjectState(value: unknown): value is Record<string, unknown> {
  return (
    isRecord(value) &&
    isNumbers(value.position, 3) &&
    isNumbers(value.rotation, 4) &&
    isNumbers(value.scale, 3) &&
    (value.hidden === undefined || typeof value.hidden === 'boolean')
  )
}

function isNumbers(value: unknown, length: number): boolean {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
