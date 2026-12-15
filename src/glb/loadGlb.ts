import { Box3, Camera, Light, LoadingManager } from 'three'
import dracoScriptUrl from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url'
import dracoWasmUrl from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { readSourceFile, type SourceFile } from '../sourceFile'
import { disposeGlbAsset, type GlbAsset } from './glbAsset'

interface GltfJson {
  asset?: { version?: string }
  buffers?: { uri?: string }[]
  images?: { uri?: string }[]
}

const GLB_MAGIC = 0x46546c67
const JSON_CHUNK = 0x4e4f534a

/**
 * 讀取模型檔，並從 companions 找出它引用的 .bin 和貼圖。
 * 失敗時 Error 的訊息可以直接顯示給使用者。
 */
export async function readGlbSource(main: File, companions: File[]): Promise<SourceFile[]> {
  const source = await readSourceFile(main)
  const json = readGltfJson(source.data)
  if (!json.asset?.version?.startsWith('2')) {
    throw new Error('只支援 glTF 2.0，這個檔案的版本不同。')
  }

  const names = [...new Set(getExternalUris(json).map(normalizeUri))].map(toFileName)
  // 選取檔案時拿不到資料夾路徑，同名的檔案無法對應，寧可拒絕也不要用錯貼圖。
  const ambiguous = names.find(
    (name, index) =>
      names.indexOf(name) !== index || companions.filter((file) => file.name === name).length > 1,
  )
  if (ambiguous) {
    throw new Error(
      `有多個檔案都叫 ${ambiguous}，無法分辨模型要用哪一個。請改成不同的檔名，或改用 .glb。`,
    )
  }

  const available = new Map(companions.map((file) => [file.name, file]))
  const missing = names.filter((name) => !available.has(name))
  if (missing.length > 0) {
    throw new Error(`缺少 ${missing.join('、')}，請和模型檔一起選取。`)
  }

  const referenced = names.map((name) => readSourceFile(available.get(name)!))
  return [source, ...(await Promise.all(referenced))]
}

/** 失敗時 Error 的訊息可以直接顯示給使用者。 */
export async function parseGlb(files: SourceFile[]): Promise<GlbAsset> {
  const [main, ...referenced] = files
  const available = new Set(referenced.map(({ name }) => name))
  const missing = getExternalUris(readGltfJson(main.data))
    .map(toFileName)
    .filter((name) => !available.has(name))
  if (missing.length > 0) throw new Error(`模型缺少 ${[...new Set(missing)].join('、')}。`)

  const urls = new Map(
    referenced.map(({ name, data }) => [name, URL.createObjectURL(new Blob([data]))]),
  )
  const blobUrls = new Set(urls.values())
  let hasLoadError = false
  const manager = new LoadingManager()
  // GLTFLoader 遇到貼圖讀取失敗時只會當作沒有貼圖，要從這裡才知道。
  manager.onError = () => {
    hasLoadError = true
  }
  manager.setURLModifier((url) => {
    if (url.startsWith('blob:')) blobUrls.add(url)
    if (/^(blob|data):/.test(url)) return url
    // 找不到時給一個無效的網址，絕對不能讓檔案內容決定要連到哪裡。
    return urls.get(toFileName(url)) ?? 'data:,'
  })
  const dracoLoader = new DRACOLoader()
  dracoLoader.setDecoderPath({ js: dracoScriptUrl, wasm: dracoWasmUrl })
  const loader = new GLTFLoader(manager)
    .setDRACOLoader(dracoLoader)
    .setMeshoptDecoder(MeshoptDecoder)

  try {
    const { scene } = await loader.parseAsync(main.data, '')
    // 檔案附的燈光會改變整個場景的明暗，相機也用不到。
    const extras = [] as (Light | Camera)[]
    scene.traverse((child) => {
      if (child instanceof Light || child instanceof Camera) extras.push(child)
    })
    for (const child of extras) child.removeFromParent()

    const bounds = new Box3().setFromObject(scene, true)
    const asset = { name: main.name.replace(/\.[^.]+$/, ''), files, template: scene, bounds }
    if (hasLoadError) {
      disposeGlbAsset(asset)
      throw new GlbContentError('模型的貼圖無法讀取，檔案可能已損壞。')
    }
    if (bounds.isEmpty()) throw new GlbContentError('這個檔案裡沒有可以顯示的物件。')
    return asset
  } catch (error) {
    if (error instanceof GlbContentError) throw error
    console.error(error)
    const isKtx2 = error instanceof Error && error.message.includes('KTX2')
    throw new Error(
      isKtx2 ? '不支援 KTX2 格式的貼圖。' : '無法解析這個 3D 模型，內容可能已損壞。',
    )
  } finally {
    dracoLoader.dispose()
    // 包含 GLTFLoader 自己建立的。貼圖解碼失敗時它不會釋放。
    for (const url of blobUrls) URL.revokeObjectURL(url)
  }
}

class GlbContentError extends Error {}

/** .gltf 本身就是 JSON，.glb 的第一個區塊是 JSON。用內容判斷，不依賴副檔名。 */
function readGltfJson(data: ArrayBuffer): GltfJson {
  const view = new DataView(data)
  let text: ArrayBuffer = data
  if (data.byteLength >= 20 && view.getUint32(0, true) === GLB_MAGIC) {
    if (view.getUint32(8, true) > data.byteLength) {
      throw new Error('GLB 檔案不完整，可能下載或複製時中斷了。')
    }
    if (view.getUint32(16, true) !== JSON_CHUNK) {
      throw new Error('只支援 glTF 2.0，這個檔案的版本不同。')
    }
    text = data.slice(20, 20 + view.getUint32(12, true))
  }
  try {
    return JSON.parse(new TextDecoder().decode(text)) as GltfJson
  } catch {
    throw new Error('這不是有效的 GLB 或 glTF 檔案。')
  }
}

function getExternalUris({ buffers = [], images = [] }: GltfJson): string[] {
  return [...buffers, ...images].flatMap(({ uri }) =>
    uri && !uri.startsWith('data:') ? [uri] : [],
  )
}

/** 同一個檔案可能有不同寫法，例如 a.png 和 ./a.png。 */
function normalizeUri(uri: string): string {
  return uri.replace(/^(\.\/)+/, '')
}

/** 選取檔案時拿不到資料夾路徑，所以只比對檔名。 */
function toFileName(uri: string): string {
  const name = uri.slice(uri.lastIndexOf('/') + 1)
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}
