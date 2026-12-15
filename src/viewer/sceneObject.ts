import type { GlbObjectInfo } from '../glb/glbAsset'
import type { IfcElementInfo } from '../ifc/ifcModel'

/** 每個可以選取的物件，userData 都是這個型別。 */
export type SceneObjectInfo = IfcElementInfo | GlbObjectInfo
