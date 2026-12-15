import type { IfcElementData, IfcPart } from './types'

/** web-ifc 輸出的一塊幾何。 */
export interface PlacedMesh {
  color: [number, number, number, number]
  /** 4x4 矩陣，column-major。 */
  matrix: ArrayLike<number>
  /** 每個頂點 6 個數字：座標 xyz、法線 xyz。 */
  vertices: Float32Array
  indices: Uint32Array
}

/**
 * 把一個構件的所有幾何合併：同顏色的合成一份，座標改成相對於構件中心。
 * 這樣構件的 Group 放在中心點，旋轉和縮放就會以自己的中心為準。
 * 沒有任何三角形時回傳 null。
 */
export function mergeElementGeometry(
  meshes: PlacedMesh[],
): Pick<IfcElementData, 'center' | 'parts'> | null {
  const placed = meshes.filter((mesh) => mesh.indices.length > 0).map(placeMesh)
  if (placed.length === 0) return null

  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { positions } of placed) {
    for (let i = 0; i < positions.length; i++) {
      const axis = i % 3
      if (positions[i] < min[axis]) min[axis] = positions[i]
      if (positions[i] > max[axis]) max[axis] = positions[i]
    }
  }
  const center: IfcElementData['center'] = [
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2,
  ]

  const byColor = new Map<string, typeof placed>()
  for (const mesh of placed) {
    const key = mesh.color.join()
    const group = byColor.get(key)
    if (group) group.push(mesh)
    else byColor.set(key, [mesh])
  }
  return { center, parts: [...byColor.values()].map((group) => mergeParts(group, center)) }
}

/** 套用位置矩陣。座標用 Float64，離原點很遠的模型才不會失去精度。 */
function placeMesh({ color, matrix: m, vertices, indices }: PlacedMesh) {
  const count = vertices.length / 6
  const positions = new Float64Array(count * 3)
  const normals = new Float32Array(count * 3)

  // 法線用餘因子矩陣轉換，非等比縮放時方向才正確。
  const n = [
    m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8],
    m[9] * m[2] - m[10] * m[1], m[10] * m[0] - m[8] * m[2], m[8] * m[1] - m[9] * m[0],
    m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4],
  ]
  const mirrored = m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0
  const sign = mirrored ? -1 : 1

  for (let i = 0; i < count; i++) {
    const v = i * 6
    const p = i * 3
    for (let axis = 0; axis < 3; axis++) {
      positions[p + axis] =
        m[axis] * vertices[v] +
        m[4 + axis] * vertices[v + 1] +
        m[8 + axis] * vertices[v + 2] +
        m[12 + axis]
      normals[p + axis] =
        sign *
        (n[axis] * vertices[v + 3] + n[3 + axis] * vertices[v + 4] + n[6 + axis] * vertices[v + 5])
    }
    const length = Math.hypot(normals[p], normals[p + 1], normals[p + 2]) || 1
    normals[p] /= length
    normals[p + 1] /= length
    normals[p + 2] /= length
  }

  return { color, positions, normals, indices: mirrored ? flipWinding(indices) : indices }
}

/** 鏡像會讓三角形的正反面顛倒，交換兩個頂點就能翻回來。 */
function flipWinding(indices: Uint32Array) {
  const flipped = indices.slice()
  for (let i = 0; i < flipped.length; i += 3) {
    flipped[i + 1] = indices[i + 2]
    flipped[i + 2] = indices[i + 1]
  }
  return flipped
}

function mergeParts(
  meshes: ReturnType<typeof placeMesh>[],
  center: IfcElementData['center'],
): IfcPart {
  const vertexTotal = meshes.reduce((sum, mesh) => sum + mesh.positions.length, 0)
  const indexTotal = meshes.reduce((sum, mesh) => sum + mesh.indices.length, 0)
  const positions = new Float32Array(vertexTotal)
  const normals = new Float32Array(vertexTotal)
  const indices = new Uint32Array(indexTotal)

  let vertexOffset = 0
  let indexOffset = 0
  for (const mesh of meshes) {
    for (let i = 0; i < mesh.positions.length; i++) {
      positions[vertexOffset + i] = mesh.positions[i] - center[i % 3]
    }
    normals.set(mesh.normals, vertexOffset)
    for (let i = 0; i < mesh.indices.length; i++) {
      indices[indexOffset + i] = mesh.indices[i] + vertexOffset / 3
    }
    vertexOffset += mesh.positions.length
    indexOffset += mesh.indices.length
  }
  return { color: meshes[0].color, positions, normals, indices }
}
