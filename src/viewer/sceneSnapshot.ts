import type { Box3, Object3D, Vector3 } from 'three'
import type { GlbAsset } from '../glb/glbAsset'
import type { SourceFile } from '../sourceFile'

export type Vector3Tuple = [number, number, number]
export type QuaternionTuple = [number, number, number, number]

export interface Transform {
  position: Vector3Tuple
  /** 四元數 xyzw。 */
  rotation: QuaternionTuple
  scale: Vector3Tuple
}

/** 物件可以編輯的所有狀態，會存進專案檔，也用來復原和重做。 */
export interface ObjectState extends Transform {
  /** 顯示中的物件沒有這個欄位，早期的專案檔也沒有。 */
  hidden?: boolean
}

export interface CameraView {
  position: Vector3Tuple
  target: Vector3Tuple
  /** 可視距離的範圍。早期的專案檔沒有記錄，這時依物件大小重新計算。 */
  clip?: [near: number, far: number]
}

/** 從指定的方向對準一個範圍，距離依畫面的長寬比計算。 */
export interface FittedView {
  bounds: Box3
  /** 從範圍的中心指向相機。 */
  direction: Vector3
}

/** 還原場景需要的所有資訊。 */
export interface SceneSnapshot {
  ifc: { source: SourceFile; elements: ({ expressId: number } & ObjectState)[] } | null
  glbObjects: ({ asset: GlbAsset } & ObjectState)[]
  camera: CameraView
}

/** 可以取代目前場景的內容，來自專案檔或範例。 */
export type RestorableScene = Omit<SceneSnapshot, 'camera'> & { camera: CameraView | FittedView }

export function readState({ position, quaternion, scale, visible }: Object3D): ObjectState {
  return {
    position: position.toArray(),
    rotation: quaternion.toArray(),
    scale: scale.toArray(),
    ...(!visible && { hidden: true }),
  }
}

export function isSameTransform(a: Transform, b: Transform): boolean {
  return (['position', 'rotation', 'scale'] as const).every((key) =>
    a[key].every((value, index) => value === b[key][index]),
  )
}

export function applyState(object: Object3D, { position, rotation, scale, hidden }: ObjectState) {
  object.position.fromArray(position)
  object.quaternion.fromArray(rotation)
  object.scale.fromArray(scale)
  object.visible = !hidden
}
