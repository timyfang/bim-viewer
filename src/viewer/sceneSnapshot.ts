import type { Object3D } from 'three'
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

export interface CameraView {
  position: Vector3Tuple
  target: Vector3Tuple
  /** 可視距離的範圍。早期的專案檔沒有記錄，這時依物件大小重新計算。 */
  clip?: [near: number, far: number]
}

/** 還原場景需要的所有資訊。 */
export interface SceneSnapshot {
  ifc: { source: SourceFile; elements: ({ expressId: number } & Transform)[] } | null
  glbObjects: ({ asset: GlbAsset } & Transform)[]
  camera: CameraView
}

export function readTransform({ position, quaternion, scale }: Object3D): Transform {
  return {
    position: position.toArray(),
    rotation: quaternion.toArray(),
    scale: scale.toArray(),
  }
}

export function isSameTransform(a: Transform, b: Transform): boolean {
  return (['position', 'rotation', 'scale'] as const).every((key) =>
    a[key].every((value, index) => value === b[key][index]),
  )
}

export function applyTransform(object: Object3D, { position, rotation, scale }: Transform) {
  object.position.fromArray(position)
  object.quaternion.fromArray(rotation)
  object.scale.fromArray(scale)
}
