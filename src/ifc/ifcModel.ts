import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertMaterial,
  SRGBColorSpace,
} from 'three'
import type { IfcElementData, IfcPart } from './types'

/** 存在每個構件 Group 的 userData 裡。 */
export interface IfcElementInfo {
  kind: 'ifc'
  expressId: number
  type: string
  name: string
}

/**
 * 建立整個 IFC 模型。每個構件是一個 Group，直接放在回傳的 Group 底下，
 * 原點在構件自己的中心。同顏色的構件共用材質。
 */
export function createIfcModel(elements: IfcElementData[]): Group {
  const materials = new Map<string, MeshLambertMaterial>()
  const getMaterial = (color: IfcPart['color']) => {
    const key = color.join()
    let material = materials.get(key)
    if (!material) {
      material = createMaterial(color)
      materials.set(key, material)
    }
    return material
  }

  const model = new Group()
  model.name = 'IFC'
  for (const { expressId, type, name, center, parts } of elements) {
    const element = new Group()
    element.name = name
    element.userData = { kind: 'ifc', expressId, type, name } satisfies IfcElementInfo
    element.position.fromArray(center)
    for (const part of parts) {
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(part.positions, 3))
      geometry.setAttribute('normal', new BufferAttribute(part.normals, 3))
      geometry.setIndex(new BufferAttribute(part.indices, 1))
      element.add(new Mesh(geometry, getMaterial(part.color)))
    }
    model.add(element)
  }
  return model
}

export function disposeIfcModel(model: Group) {
  const materials = new Set<MeshLambertMaterial>()
  model.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    materials.add(object.material)
  })
  for (const material of materials) material.dispose()
}

function createMaterial([r, g, b, a]: IfcPart['color']) {
  return new MeshLambertMaterial({
    color: new Color().setRGB(r, g, b, SRGBColorSpace),
    // IFC 檔案的面不一定都朝外，只畫正面會有破洞。
    side: DoubleSide,
    transparent: a < 1,
    opacity: a,
    depthWrite: a === 1,
  })
}
