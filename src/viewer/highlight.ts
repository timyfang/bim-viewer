import { Color, Line, Mesh, Points, type Material, type Object3D } from 'three'

const HIGHLIGHT_COLOR = new Color(0x1d6fd8)

/** 會畫出東西的物件。glTF 除了三角形，也可以包含線段和點。 */
export type Drawable = Mesh | Line | Points

export function isDrawable(object: Object3D): object is Drawable {
  return object instanceof Mesh || object instanceof Line || object instanceof Points
}

/**
 * 把物件染成藍色，回傳還原用的函式。
 *
 * 材質可能和其他物件共用，所以換成複製出來的材質，不直接修改原本的。
 */
export function highlight(object: Object3D): () => void {
  const originals = new Map<Drawable, Drawable['material']>()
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
    if (!isDrawable(child)) return
    const { material } = child
    originals.set(child, material)
    child.material = Array.isArray(material) ? material.map(tint) : tint(material)
  })

  return () => {
    for (const [drawable, material] of originals) drawable.material = material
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
