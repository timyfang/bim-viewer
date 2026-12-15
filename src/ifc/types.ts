/** 構件中同一種顏色的幾何。 */
export interface IfcPart {
  /** RGBA，0 到 1，sRGB 色彩空間。 */
  color: [number, number, number, number]
  /** 相對於構件中心的座標，單位是公尺。 */
  positions: Float32Array<ArrayBuffer>
  normals: Float32Array<ArrayBuffer>
  indices: Uint32Array<ArrayBuffer>
}

export interface IfcElementData {
  /** IFC 檔案裡的編號（#123）。同一個檔案每次載入都相同。 */
  expressId: number
  /** 例如 IfcWall。 */
  type: string
  name: string
  /** 構件包圍盒的中心，場景座標，Y 軸朝上。 */
  center: [number, number, number]
  parts: IfcPart[]
}

export interface IfcProgress {
  stage: 'read' | 'parse' | 'geometry'
  /** 0 到 1。這個階段無法估計進度時是 null。 */
  ratio: number | null
}

export type IfcWorkerMessage =
  | { kind: 'progress'; progress: IfcProgress }
  | { kind: 'done'; elements: IfcElementData[] }
  | { kind: 'error'; message: string }
