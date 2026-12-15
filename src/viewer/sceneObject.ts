import type { GlbObjectInfo } from '../glb/glbAsset'
import type { IfcElementInfo } from '../ifc/ifcModel'

/** 每個可以選取的物件，userData 都是這個型別。 */
export type SceneObjectInfo = IfcElementInfo | GlbObjectInfo

/** 物件清單裡的一個物件。 */
export interface SceneObjectItem {
  id: number
  info: SceneObjectInfo
  hidden: boolean
}
