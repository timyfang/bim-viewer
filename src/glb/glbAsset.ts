import {
  Box3,
  Group,
  InstancedMesh,
  Material,
  SkinnedMesh,
  Texture,
  Vector3,
  type Object3D,
} from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { SourceFile } from '../sourceFile'
import { isDrawable } from '../viewer/highlight'

/** 一個載入過的 GLB / glTF 模型。同一個模型可以在場景裡放很多份，共用幾何和貼圖。 */
export interface GlbAsset {
  name: string
  /** 原始檔案，存專案時要用。第一個是 .glb 或 .gltf，後面是它引用的 .bin 和貼圖。 */
  files: SourceFile[]
  /** 不直接放進場景，每次加入時複製一份。 */
  template: Object3D
  bounds: Box3
}

/** 存在每個 GLB 物件 Group 的 userData 裡。 */
export interface GlbObjectInfo {
  kind: 'glb'
  name: string
  asset: GlbAsset
}

/**
 * 建立一個可以放進場景的物件。
 * 原點在模型底部的中心，所以站在地面上的物件縮放後仍然貼著地面。
 */
export function createGlbObject(asset: GlbAsset): Group {
  const content = clone(asset.template)
  const origin = asset.bounds.getCenter(new Vector3()).setY(asset.bounds.min.y)
  content.position.sub(origin)

  const object = new Group()
  object.name = asset.name
  object.userData = { kind: 'glb', name: asset.name, asset } satisfies GlbObjectInfo
  object.add(content)
  return object
}

/** 釋放這個物件獨有的資源。幾何和貼圖屬於 GlbAsset，由 disposeGlbAsset 釋放。 */
export function disposeGlbObject(object: Object3D) {
  object.traverse((child) => {
    if (child instanceof SkinnedMesh) child.skeleton.dispose()
    // 每一份都有自己的 instanceMatrix，不會隨共用的幾何一起釋放。
    if (child instanceof InstancedMesh) child.dispose()
  })
}

export function disposeGlbAsset({ template }: GlbAsset) {
  const materials = new Set<Material>()
  template.traverse((child) => {
    if (!isDrawable(child)) return
    child.geometry.dispose()
    for (const material of [child.material].flat()) materials.add(material)
  })
  // 同一張貼圖可能用在好幾個地方，例如粗糙度和金屬程度，只釋放一次。
  const textures = new Set<Texture>()
  for (const material of materials) {
    // 環境貼圖由 Viewer 提供，所有物件共用，不能在這裡釋放。
    if ('envMap' in material) material.envMap = null
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value)
    }
    material.dispose()
  }
  for (const texture of textures) {
    if (texture.image instanceof ImageBitmap) texture.image.close()
    texture.dispose()
  }
}

/** 檔名和內容都相同，就是同一個模型。 */
export function hasSameFiles(a: SourceFile[], b: SourceFile[]): boolean {
  return (
    a.length === b.length &&
    a.every((file, index) => file.name === b[index].name && hasSameBytes(file.data, b[index].data))
  )
}

function hasSameBytes(a: ArrayBuffer, b: ArrayBuffer): boolean {
  if (a.byteLength !== b.byteLength) return false
  const left = new Uint8Array(a)
  const right = new Uint8Array(b)
  return left.every((byte, index) => byte === right[index])
}
