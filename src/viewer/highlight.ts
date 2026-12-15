import { Color, Mesh, type Material, type Object3D } from 'three'

const HIGHLIGHT_COLOR = new Color(0x1d6fd8)

/**
 * 把物件染成藍色，回傳還原用的函式。
 *
 * 材質可能和其他物件共用，所以換成複製出來的材質，不直接修改原本的。
 */
export function highlight(object: Object3D): () => void {
  const originals = new Map<Mesh, Mesh['material']>()
  const tinted = new Map<Material, Material>()
  const tint = (material: Material) => {
    let copy = tinted.get(material)
    if (!copy) {
      copy = createTinted(material)
      tinted.set(material, copy)
    }
    return copy
  }

  object.traverse((child) => {
    if (!(child instanceof Mesh)) return
    const material: Mesh['material'] = child.material
    originals.set(child, material)
    child.material = Array.isArray(material) ? material.map(tint) : tint(material)
  })

  return () => {
    for (const [mesh, material] of originals) mesh.material = material
    for (const material of tinted.values()) material.dispose()
  }
}

function createTinted(material: Material): Material {
  const copy = material.clone()
  if ('color' in copy && copy.color instanceof Color) copy.color.lerp(HIGHLIGHT_COLOR, 0.85)
  // 加上一點自發光，背光面和深色物件也看得出來。
  if ('emissive' in copy && copy.emissive instanceof Color) {
    copy.emissive.copy(HIGHLIGHT_COLOR).multiplyScalar(0.3)
  }
  return copy
}
