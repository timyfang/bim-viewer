import * as WebIfc from 'web-ifc'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'
import { mergeElementGeometry, type PlacedMesh } from './elementGeometry'
import type { IfcElementData, IfcProgress, IfcWorkerMessage } from './types'

/**
 * 有幾何但不是實體的構件：開口、空間、區域。
 * 顯示出來會包住或擋住真正的構件，點選時也會先選到它們。
 */
const NON_PHYSICAL_TYPES = new Set([
  WebIfc.IFCOPENINGELEMENT,
  WebIfc.IFCOPENINGSTANDARDCASE,
  WebIfc.IFCVOIDINGFEATURE,
  WebIfc.IFCVIRTUALELEMENT,
  WebIfc.IFCSPACE,
  WebIfc.IFCSPATIALZONE,
  WebIfc.IFCEXTERNALSPATIALELEMENT,
])

/** 訊息會直接顯示給使用者。 */
class IfcFileError extends Error {}

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  try {
    reportProgress({ stage: 'read', ratio: null })
    const bytes = new Uint8Array(await file.arrayBuffer())
    assertCompleteIfc(bytes)
    const elements = await parseIfc(bytes)
    const buffers = elements.flatMap(({ parts }) =>
      parts.flatMap((part) => [part.positions.buffer, part.normals.buffer, part.indices.buffer]),
    )
    post({ kind: 'done', elements }, buffers)
  } catch (error) {
    if (error instanceof IfcFileError) {
      post({ kind: 'error', message: error.message })
    } else {
      console.error(error)
      post({ kind: 'error', message: '無法解析這個 IFC 檔案，內容可能已損壞。' })
    }
  }
}

/** web-ifc 遇到非 IFC 內容會崩潰，遇到不完整的檔案則會默默少載構件，所以先檢查頭尾。 */
function assertCompleteIfc(bytes: Uint8Array) {
  const decoder = new TextDecoder()
  if (!decoder.decode(bytes.subarray(0, 1024)).includes('ISO-10303-21;')) {
    throw new IfcFileError('這不是 IFC 檔案。')
  }
  if (!decoder.decode(bytes.subarray(-1024)).includes('END-ISO-10303-21')) {
    throw new IfcFileError('IFC 檔案不完整，可能下載或複製時中斷了。')
  }
}

async function parseIfc(bytes: Uint8Array): Promise<IfcElementData[]> {
  reportProgress({ stage: 'parse', ratio: null })
  const api = new WebIfc.IfcAPI()
  await api.Init(() => wasmUrl, true)
  const modelId = api.OpenModel(bytes)

  const types = [...api.GetIfcEntityList(modelId)]
    .filter((type) => api.IsIfcElement(type) && !NON_PHYSICAL_TYPES.has(type))
    .map((type) => ({ type, count: api.GetLineIDsWithType(modelId, type).size() }))
    .filter(({ count }) => count > 0)
  const total = types.reduce((sum, { count }) => sum + count, 0)

  const elements: IfcElementData[] = []
  let finished = 0
  for (const { type, count } of types) {
    const typeName = api.GetNameFromTypeCode(type)
    // 回呼的 index 在每個類型都從 0 開始，加上前面類型的數量才是整體進度。
    api.StreamAllMeshesWithTypes(modelId, [type], (mesh, index) => {
      const geometry = mergeElementGeometry(readMeshes(api, modelId, mesh))
      if (geometry) {
        const name = api.GetLine(modelId, mesh.expressID).Name?.value
        elements.push({ expressId: mesh.expressID, type: typeName, name: name || typeName, ...geometry })
      }
      reportProgress({ stage: 'geometry', ratio: (finished + index + 1) / total })
    })
    finished += count
    // 沒有幾何的構件不會觸發回呼，在這裡補上。
    reportProgress({ stage: 'geometry', ratio: finished / total })
  }

  if (elements.length === 0) throw new IfcFileError('這個 IFC 檔案裡沒有可以顯示的構件。')
  return elements
}

function readMeshes(api: WebIfc.IfcAPI, modelId: number, mesh: WebIfc.FlatMesh): PlacedMesh[] {
  const meshes: PlacedMesh[] = []
  for (let i = 0; i < mesh.geometries.size(); i++) {
    const { color, flatTransformation, geometryExpressID } = mesh.geometries.get(i)
    const geometry = api.GetGeometry(modelId, geometryExpressID)
    meshes.push({
      color: [color.x, color.y, color.z, color.w],
      matrix: flatTransformation,
      vertices: api.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize()),
      indices: api.GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize()),
    })
    geometry.delete()
  }
  return meshes
}

let lastProgress = ''

/** 大模型有數萬個構件，百分比有變化時才送出訊息。 */
function reportProgress(progress: IfcProgress) {
  const key = `${progress.stage}:${progress.ratio === null ? '' : Math.floor(progress.ratio * 100)}`
  if (key === lastProgress) return
  lastProgress = key
  post({ kind: 'progress', progress })
}

function post(message: IfcWorkerMessage, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer })
}
