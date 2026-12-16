import {
  AxesHelper,
  Box3,
  Color,
  DirectionalLight,
  Frustum,
  GridHelper,
  Group,
  HemisphereLight,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import {
  createGlbObject,
  disposeGlbAsset,
  disposeGlbObject,
  hasSameFiles,
  type GlbAsset,
  type GlbObjectInfo,
} from '../glb/glbAsset'
import { disposeIfcModel, type IfcElementInfo } from '../ifc/ifcModel'
import type { SourceFile } from '../sourceFile'
import { fromIfcAngles, fromIfcAxes, swapScaleAxes, toIfcAngles, toIfcAxes } from './coordinates'
import { getAverageScale, ObjectEditor, type TransformMode } from './ObjectEditor'
import type { SceneObjectInfo, SceneObjectItem } from './sceneObject'
import {
  applyState,
  isSameTransform,
  readState,
  type CameraView,
  type FittedView,
  type ObjectState,
  type RestorableScene,
  type SceneSnapshot,
  type Vector3Tuple,
} from './sceneSnapshot'

/** 預設的觀看方向，從模型中心指向相機。 */
const VIEW_DIRECTION = new Vector3(12, 9, 12).normalize()
const GRID_COLOR = 0xc9d0d8
const GRID_CENTER_COLOR = 0x8a94a0
const DEFAULT_FAR = 2000
const EMPTY_SCENE_VIEW: CameraView = {
  position: VIEW_DIRECTION.clone().multiplyScalar(19).toArray(),
  target: [0, 0, 0],
}
/** 可以復原的步驟數量。 */
const MAX_STEPS = 100
/** 已經刪除、但還能復原的模型最多保留幾個。一棵棕櫚樹就要 30 幾 MB。 */
const MAX_DELETED_ASSETS = 10

export interface SceneVersion {
  revision: number
  isEmpty: boolean
}

/** 記錄這一步另一邊的狀態。復原或重做時和目前的狀態交換，所以兩個方向的做法相同。 */
interface HistoryStep {
  object: Object3D
  /** null 代表這一步是加入或刪除物件。 */
  state: ObjectState | null
  revision: number
}

type TransformStep = HistoryStep & { state: ObjectState }

export interface HistoryState {
  canUndo: boolean
  canRedo: boolean
}

/** 選取的物件目前的變換，顯示在工具列。使用 IFC 座標系，Z 軸朝上。 */
export interface SelectionTransform {
  position: Vector3Tuple
  /** 繞三個軸旋轉的角度，單位是度。 */
  rotation: Vector3Tuple
  /** 三個方向各是原始大小的幾倍。方向跟著物件旋轉。 */
  scale: Vector3Tuple
  averageScale: number
}

export interface ViewerCallbacks {
  onSelectionChange: (selection: SceneObjectInfo | null) => void
  onTransformChange: (transform: SelectionTransform) => void
  onHistoryChange: (history: HistoryState) => void
  onObjectsChange: (objects: SceneObjectItem[]) => void
  onUnsavedChange: (unsaved: boolean) => void
}

/**
 * 管理 three.js 的場景、相機和繪製，不依賴 React。
 *
 * 座標採用 three.js 慣例：Y 軸朝上，單位是公尺。
 * 只在畫面有變動時才繪製，改動場景後要呼叫 requestRender()。
 */
export class Viewer {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(50, 1, 0.1, DEFAULT_FAR)

  private readonly renderer: WebGLRenderer
  private readonly controls: OrbitControls
  private readonly editor: ObjectEditor
  private readonly axes = new AxesHelper(2)
  private readonly resizeObserver: ResizeObserver
  private grid = createEmptyGrid()
  private ifcModel: Group | null = null
  private ifcSource: SourceFile | null = null
  private readonly glbObjects = new Group()
  private environment: WebGLRenderTarget | null = null
  /** 重設視角時回到這裡，也就是載入模型或開啟專案當時的視角。 */
  private homeView: CameraView | FittedView = EMPTY_SCENE_VIEW
  private frameId = 0
  /** 場景內容每改變一次就換成新的編號，復原時換回原本的。轉動視角不算。 */
  private currentRevision = 0
  /** 用過的最大編號。復原後再編輯也不會用到重複的編號。 */
  private lastRevision = 0
  private saved: SceneVersion = { revision: 0, isEmpty: true }
  private readonly undoSteps: HistoryStep[] = []
  private readonly redoSteps: HistoryStep[] = []
  /** 正在拖控制桿或拉桿時，記錄拖曳前的狀態。 */
  private dragStart: TransformStep | null = null

  /** 瀏覽器無法使用 WebGL 時會拋出錯誤。 */
  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: ViewerCallbacks,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true })
    container.appendChild(this.renderer.domElement)

    this.scene.background = new Color(0xeef1f4)
    // 兩盞燈的強度相加不超過 π，最亮的面才不會過曝而偏離 IFC 指定的顏色。
    const sun = new DirectionalLight(0xffffff, 1.4)
    sun.position.set(10, 20, 8)
    const sky = new HemisphereLight(0xffffff, 0x9aa5b1, 1.7)
    this.glbObjects.name = 'GLB'
    // 座標軸也用 IFC 的方向，藍色的 Z 軸朝上。
    this.axes.rotation.x = -Math.PI / 2
    this.scene.add(sky, sun, this.grid, this.axes, this.glbObjects)

    this.controls = new OrbitControls(this.camera)
    this.controls.enableDamping = true
    // 朝游標位置縮放，不在模型中心的構件也能直接拉近看。
    this.controls.zoomToCursor = true
    this.controls.addEventListener('change', this.requestRender)

    this.editor = new ObjectEditor({
      scene: this.scene,
      camera: this.camera,
      canvas: this.renderer.domElement,
      orbit: this.controls,
      requestRender: this.requestRender,
      onSelectionChange: (object) => {
        callbacks.onSelectionChange(object && (object.userData as SceneObjectInfo))
        this.reportTransform()
      },
      onDragStart: (object) => {
        this.dragStart = this.startEdit(object)
      },
      onObjectChange: () => {
        this.markChanged()
        this.reportTransform()
      },
      onDragEnd: () => {
        const step = this.dragStart
        this.dragStart = null
        if (step) this.finishEdit(step)
      },
      onDeleteKey: () => this.deleteSelection(),
    })
    this.editor.containers.add(this.glbObjects)
    // 要在 ObjectEditor 之後才接上畫布。按下控制桿時會先停用視角控制，它就不會追蹤這次拖曳。
    // 順序相反的話，拖曳中途取消時，剩下的移動會變成轉動視角。
    this.controls.connect(this.renderer.domElement)
    this.resetView()

    this.resizeObserver = new ResizeObserver(this.resize)
    this.resizeObserver.observe(container)
    this.resize()
  }

  /** 排定在下一個畫格繪製。同一個畫格內呼叫多次只會畫一次。 */
  readonly requestRender = () => {
    if (this.frameId === 0) this.frameId = requestAnimationFrame(this.render)
  }

  /** 換上新的 IFC 模型並對準它。原本的 IFC 模型會移除，GLB 物件保留。 */
  setIfcModel(model: Group, source: SourceFile) {
    this.removeIfcModel()
    // 先前的步驟可能屬於被取代的構件，版本編號也對應到原本的 IFC，不能再復原。
    this.clearHistory()
    this.ifcModel = model
    this.ifcSource = source
    this.scene.add(model)
    this.editor.containers.add(model)
    this.markChanged()
    // 場景裡只有剛載入的 IFC，還沒有任何編輯，不需要提醒儲存。
    if (this.glbObjects.children.length === 0) this.markSaved(this.version)

    const bounds = new Box3().setFromObject(model)
    this.fitGrid(bounds)
    this.setHomeView({ bounds, direction: VIEW_DIRECTION })
    this.reportObjects()
    this.requestRender()
  }

  /** 已經載入過相同的模型時回傳它，加入第二份就不用重新解析。 */
  findGlbAsset(files: SourceFile[]): GlbAsset | undefined {
    return this.getGlbAssets().find((asset) => hasSameFiles(asset.files, files))
  }

  /** 把 GLB 放到畫面中央的地面上並選取它。 */
  addGlb(asset: GlbAsset) {
    this.applyEnvironment(asset)
    const object = createGlbObject(asset)
    this.placeOnGround(object)
    this.glbObjects.add(object)
    this.record({ object, state: null, revision: this.currentRevision })
    this.markChanged()
    this.reportObjects()
    if (!this.ifcModel && this.glbObjects.children.length === 1) {
      this.setHomeView({ bounds: new Box3().setFromObject(object), direction: VIEW_DIRECTION })
    }
    this.editor.select(object)
  }

  get isEmpty(): boolean {
    return !this.ifcModel && this.glbObjects.children.length === 0
  }

  /** 目前的場景版本。儲存前先記下來，完成後交給 markSaved()。 */
  get version(): SceneVersion {
    return { revision: this.currentRevision, isEmpty: this.isEmpty }
  }

  get hasUnsavedChanges(): boolean {
    // 存過內容再刪光，也是需要儲存的變更。從頭到尾都是空的才不用。
    if (this.isEmpty && this.saved.isEmpty) return false
    return this.currentRevision !== this.saved.revision
  }

  /** 記錄這個版本已經儲存。儲存期間如果又有變更，仍然會算是未儲存。 */
  markSaved(version: SceneVersion) {
    this.saved = version
    this.reportUnsaved()
  }

  takeSnapshot(): SceneSnapshot {
    return {
      ifc: this.ifcModel &&
        this.ifcSource && {
          source: this.ifcSource,
          elements: this.ifcModel.children.map((element) => ({
            expressId: (element.userData as IfcElementInfo).expressId,
            ...readState(element),
          })),
        },
      glbObjects: this.getGlbObjects().map((object) => ({
        asset: (object.userData as GlbObjectInfo).asset,
        ...readState(object),
      })),
      camera: {
        position: this.camera.position.toArray(),
        target: this.controls.target.toArray(),
        clip: [this.camera.near, this.camera.far],
      },
    }
  }

  /** 取代整個場景，並當成已經儲存的狀態。ifcModel 是 ifc 解析後的模型。 */
  restoreScene({ ifc, glbObjects, camera }: RestorableScene, ifcModel: Group | null) {
    this.clear()
    if (ifc && ifcModel) {
      this.setIfcModel(ifcModel, ifc.source)
      const elements = new Map(
        ifcModel.children.map((element) => [
          (element.userData as IfcElementInfo).expressId,
          element,
        ]),
      )
      for (const { expressId, ...state } of ifc.elements) {
        // 開啟專案時已經確認過兩邊的構件一一對應。
        applyState(elements.get(expressId)!, state)
      }
    }
    for (const { asset, ...state } of glbObjects) {
      this.applyEnvironment(asset)
      const object = createGlbObject(asset)
      applyState(object, state)
      this.glbObjects.add(object)
    }
    // 沒有 IFC 時，還是要依物件大小調整可視距離。
    if (!ifcModel && glbObjects.length > 0) {
      this.fitCamera(new Box3().setFromObject(this.glbObjects), VIEW_DIRECTION)
    }
    this.setHomeView(camera)
    this.markChanged()
    this.markSaved(this.version)
    this.reportObjects()
    this.requestRender()
  }

  /** 回到載入模型或開啟專案當時的視角。 */
  resetView() {
    this.applyView(this.homeView)
  }

  /** 從清單選取物件。物件完全不在畫面裡時，會移動視角讓它出現。 */
  selectObject(id: number) {
    const object = this.findObject(id)
    if (!object?.visible || !this.editor.isReady) return
    this.editor.select(object)
    this.reveal(object)
  }

  setHidden(id: number, hidden: boolean) {
    const object = this.findObject(id)
    if (!object || !this.editor.isReady) return
    if (this.editor.selection === object) this.editor.select(null)
    this.record({ object, state: readState(object), revision: this.currentRevision })
    object.visible = !hidden
    this.markChanged()
    this.reportObjects()
    this.requestRender()
  }

  deleteSelection() {
    if (this.editor.selection) this.deleteObject(this.editor.selection.id)
  }

  /** 刪除 GLB 物件。IFC 構件不能刪除，不做任何事。 */
  deleteObject(id: number) {
    const object = this.findObject(id)
    if (object?.parent !== this.glbObjects || !this.editor.isReady) return
    if (this.editor.selection === object) this.editor.select(null)
    this.glbObjects.remove(object)
    // 先不釋放資源，復原時要放回場景。
    this.record({ object, state: null, revision: this.currentRevision })
    this.markChanged()
    this.reportObjects()
    this.requestRender()
  }

  /** 回到上一步。 */
  undo() {
    this.moveStep(this.undoSteps, this.redoSteps)
  }

  /** 重做剛才復原的步驟。 */
  redo() {
    this.moveStep(this.redoSteps, this.undoSteps)
  }

  /** 載入會取代場景的檔案時要先停用編輯，否則期間的變更會被無聲覆蓋。 */
  setEditable(editable: boolean) {
    this.editor.setEnabled(editable)
  }

  setTransformMode(mode: TransformMode) {
    this.editor.setMode(mode)
  }

  /** 把選取的物件移到指定的位置，使用 IFC 座標系。 */
  moveSelectionTo(position: Vector3Tuple) {
    this.editSelection((object) => object.position.fromArray(fromIfcAxes(position)))
  }

  /** 把選取的物件轉到指定的角度，使用 IFC 座標系，單位是度。 */
  rotateSelectionTo(angles: Vector3Tuple) {
    this.editSelection((object) => object.quaternion.fromArray(fromIfcAngles(angles)))
  }

  /** 分別設定三個方向的倍率。 */
  scaleSelectionTo(scale: Vector3Tuple) {
    this.editSelection((object) => object.scale.fromArray(swapScaleAxes(scale)))
  }

  /** 用拉桿縮放選取的物件。拖動期間連續呼叫，放開時呼叫 finishScaling()，整段算一個步驟。 */
  scaleSelection(scale: number) {
    this.editor.scaleTo(scale)
  }

  finishScaling() {
    this.editor.finishScaling()
  }

  dispose() {
    this.resizeObserver.disconnect()
    this.editor.dispose()
    this.controls.removeEventListener('change', this.requestRender)
    this.controls.dispose()
    this.clear()
    this.environment?.dispose()
    this.grid.dispose()
    this.axes.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
    cancelAnimationFrame(this.frameId)
  }

  /** 移除所有物件，回到空場景。 */
  private clear() {
    this.editor.select(null)
    this.clearHistory()
    this.removeIfcModel()
    const objects = [...this.glbObjects.children]
    this.glbObjects.clear()
    this.disposeGlbs(objects)
    this.replaceGrid(createEmptyGrid())
    this.axes.visible = true
  }

  private readonly markChanged = () => {
    this.currentRevision = ++this.lastRevision
    this.reportUnsaved()
  }

  private reportUnsaved() {
    this.callbacks.onUnsavedChange(this.hasUnsavedChanges)
  }

  private getObjects(): Object3D[] {
    return [...this.getGlbObjects(), ...(this.ifcModel?.children ?? [])]
  }

  /** 依加入的順序排列。復原刪除的物件時會放回最後面，所以要依編號排序，清單和存檔的順序才不會變。 */
  private getGlbObjects(): Object3D[] {
    return [...this.glbObjects.children].sort((a, b) => a.id - b.id)
  }

  private findObject(id: number): Object3D | undefined {
    return this.getObjects().find((object) => object.id === id)
  }

  private reportObjects() {
    this.callbacks.onObjectsChange(
      this.getObjects().map(({ id, visible, userData }) => ({
        id,
        info: userData as SceneObjectInfo,
        hidden: !visible,
      })),
    )
  }

  private reportTransform() {
    const object = this.editor.selection
    if (!object) return
    this.callbacks.onTransformChange({
      position: toIfcAxes(object.position.toArray()),
      rotation: toIfcAngles(object.quaternion.toArray()),
      scale: swapScaleAxes(object.scale.toArray()),
      averageScale: getAverageScale(object),
    })
  }

  /** 改變物件的位置、旋轉或縮放之前呼叫，改完後交給 finishEdit()。 */
  private startEdit(object: Object3D): TransformStep {
    return { object, state: readState(object), revision: this.currentRevision }
  }

  private finishEdit(step: TransformStep) {
    if (!isSameTransform(step.state, readState(step.object))) {
      this.record(step)
      return
    }
    // 沒有拖動，或是拖回原位，不算一個步驟。版本也換回原本的，才不會提醒儲存。
    // 來回計算會留下極小的誤差，所以要還原成完全相同的數值。
    applyState(step.object, step.state)
    this.currentRevision = step.revision
    this.reportUnsaved()
  }

  /** 一次完成的編輯，算一個步驟。 */
  private editSelection(change: (object: Object3D) => void) {
    const object = this.editor.selection
    if (!object || !this.editor.isReady) return
    const step = this.startEdit(object)
    change(object)
    this.markChanged()
    this.finishEdit(step)
    this.reportTransform()
    this.requestRender()
  }

  /** 記錄一個新的步驟。之前復原的步驟接不上新的內容，不能再重做。 */
  private record(step: HistoryStep) {
    this.undoSteps.push(step)
    this.discardSteps(this.redoSteps)
    while (this.undoSteps.length > MAX_STEPS || this.countDeletedAssets() > MAX_DELETED_ASSETS) {
      this.discardSteps(this.undoSteps, 1)
    }
    this.reportHistory()
  }

  /** 執行 from 的最後一個步驟，再移到 to。 */
  private moveStep(from: HistoryStep[], to: HistoryStep[]) {
    if (!this.editor.isReady) return
    const step = from.pop()
    if (!step) return
    const { object, state, revision } = step
    if (state) {
      step.state = readState(object)
      applyState(object, state)
    } else if (object.parent) {
      this.glbObjects.remove(object)
    } else {
      this.glbObjects.add(object)
    }
    // 選取受影響的物件，才看得出來改變了什麼。
    if (object.parent && object.visible) this.editor.select(object)
    else if (this.editor.selection === object) this.editor.select(null)
    // 內容和那個版本完全相同。如果剛好是存檔時的版本，就不會再提醒儲存。
    step.revision = this.currentRevision
    this.currentRevision = revision
    to.push(step)
    this.reportUnsaved()
    this.reportTransform()
    this.reportHistory()
    this.reportObjects()
    this.requestRender()
  }

  private reportHistory() {
    this.callbacks.onHistoryChange({
      canUndo: this.undoSteps.length > 0,
      canRedo: this.redoSteps.length > 0,
    })
  }

  private clearHistory() {
    this.discardSteps(this.undoSteps)
    this.discardSteps(this.redoSteps)
    this.reportHistory()
  }

  /** 捨棄最早的 count 個步驟，並釋放只有這些步驟還在使用的物件。 */
  private discardSteps(steps: HistoryStep[], count = steps.length) {
    const discarded = getDetachedObjects(steps.splice(0, count))
    const needed = getDetachedObjects([...this.undoSteps, ...this.redoSteps])
    this.disposeGlbs(discarded.filter((object) => !needed.includes(object)))
  }

  private removeIfcModel() {
    if (!this.ifcModel) return
    // 先取消選取，讓構件換回原本的材質，下面才能全部釋放。
    this.editor.select(null)
    this.editor.containers.delete(this.ifcModel)
    this.scene.remove(this.ifcModel)
    disposeIfcModel(this.ifcModel)
    this.ifcModel = null
    this.ifcSource = null
  }

  /** 釋放已經移出場景的物件，以及沒有其他物件使用的模型。 */
  private disposeGlbs(objects: Object3D[]) {
    objects.forEach(disposeGlbObject)
    const assetsInUse = this.getGlbAssets()
    for (const asset of getAssets(objects)) {
      if (!assetsInUse.includes(asset)) disposeGlbAsset(asset)
    }
  }

  private countDeletedAssets(): number {
    return this.getGlbAssets().length - getAssets(this.glbObjects.children).length
  }

  /** 還在使用的模型，包含不在場景裡、但可以復原或重做的物件。 */
  private getGlbAssets(): GlbAsset[] {
    const detached = getDetachedObjects([...this.undoSteps, ...this.redoSteps])
    return getAssets([...this.glbObjects.children, ...detached])
  }

  /**
   * 金屬材質沒有環境可以反射時會是黑的。
   * 直接設在材質上，不用 scene.environment，否則 IFC 構件的顏色也會改變。
   */
  private applyEnvironment(asset: GlbAsset) {
    if (!this.environment) {
      const generator = new PMREMGenerator(this.renderer)
      const room = new RoomEnvironment()
      this.environment = generator.fromScene(room)
      room.dispose()
      generator.dispose()
    }
    const { texture } = this.environment
    asset.template.traverse((child) => {
      if (!(child instanceof Mesh)) return
      for (const material of [child.material].flat()) {
        if (!(material instanceof MeshStandardMaterial)) continue
        material.envMap = texture
        // 非金屬由場景的兩盞燈照亮，再加環境光會過曝，所以強度跟著金屬程度走。
        // 有金屬貼圖時每個位置不同，取折衷值。
        material.envMapIntensity = material.metalnessMap ? 0.3 : material.metalness
      }
    })
  }

  /** 放在畫面中央的地面上。位置已經有其他 GLB 物件時，往旁邊移到不重疊為止。 */
  private placeOnGround(object: Object3D) {
    const { x, z } = this.controls.target
    object.position.set(x, this.grid.position.y, z)

    const others = this.glbObjects.children.map((other) => new Box3().setFromObject(other))
    const box = new Box3().setFromObject(object)
    const gap = Math.max(box.getSize(new Vector3()).x * 0.1, 0.01)
    // 每次直接移到擋住的物件旁邊。每個物件最多擋一次，所以次數不會超過物件數量。
    for (let i = 0; i < others.length; i++) {
      const blocker = others.find((other) => other.intersectsBox(box))
      if (!blocker) break
      const offset = new Vector3(blocker.max.x - box.min.x + gap, 0, 0)
      object.position.add(offset)
      box.translate(offset)
    }
  }

  private setHomeView(view: CameraView | FittedView) {
    this.homeView = view
    this.applyView(view)
  }

  private applyView(view: CameraView | FittedView) {
    if ('bounds' in view) {
      this.fitCamera(view.bounds, view.direction)
      return
    }
    if (view.clip) {
      ;[this.camera.near, this.camera.far] = view.clip
      this.camera.updateProjectionMatrix()
    }
    this.moveCamera(new Vector3().fromArray(view.position), new Vector3().fromArray(view.target))
  }

  /** 從 direction 的方向看過去，把相機放在剛好能看見整個範圍的距離。 */
  private fitCamera(bounds: Box3, direction: Vector3) {
    const center = bounds.getCenter(new Vector3())
    const right = new Vector3().crossVectors(this.camera.up, direction).normalize()
    const up = new Vector3().crossVectors(direction, right)
    const tanY = Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    const tanX = tanY * this.camera.aspect

    // 每個角落都要落在視野內，取需要的最遠距離。
    let distance = 0
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          const corner = new Vector3(x, y, z).sub(center)
          const spread = Math.max(
            Math.abs(corner.dot(right)) / tanX,
            Math.abs(corner.dot(up)) / tanY,
          )
          distance = Math.max(distance, corner.dot(direction) + spread)
        }
      }
    }
    distance = Math.max(distance * 1.1, 0.5)

    const radius = bounds.getSize(new Vector3()).length() / 2
    this.camera.near = MathUtils.clamp(radius / 200, 0.01, 1)
    this.camera.far = Math.max(DEFAULT_FAR, radius * 50)
    this.camera.updateProjectionMatrix()
    this.moveCamera(center.clone().addScaledVector(direction, distance), center)
  }

  /** 物件完全不在畫面裡時，保持觀看方向移到它前面，距離至少能看見整個物件。 */
  private reveal(object: Object3D) {
    const bounds = new Box3().setFromObject(object)
    this.camera.updateMatrixWorld()
    const { projectionMatrix, matrixWorldInverse } = this.camera
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(projectionMatrix, matrixWorldInverse),
    )
    if (frustum.intersectsBox(bounds)) return

    const { center, radius } = bounds.getBoundingSphere(new Sphere())
    const direction = this.camera.position.clone().sub(this.controls.target).normalize()
    const fitDistance = radius / Math.sin(MathUtils.degToRad(this.camera.fov / 2))
    const distance = Math.max(this.controls.getDistance(), fitDistance)
    this.moveCamera(center.clone().addScaledVector(direction, distance), center)
  }

  private moveCamera(position: Vector3, target: Vector3) {
    // 物件的座標大到平方會溢位時，保持原本的視角。否則畫面會消失，存下的專案檔也打不開。
    if (!Number.isFinite(position.lengthSq() + target.lengthSq())) return
    // 關掉阻尼再 update() 會清掉還沒跑完的轉動，否則它會繼續帶動新的視角。
    this.controls.enableDamping = false
    this.controls.update()
    this.controls.enableDamping = true
    this.camera.position.copy(position)
    this.controls.target.copy(target)
    this.controls.update()
  }

  /** 把格線移到模型正下方，大小配合模型。座標軸只在空場景時顯示。 */
  private fitGrid(bounds: Box3) {
    const size = bounds.getSize(new Vector3())
    const center = bounds.getCenter(new Vector3())
    const span = Math.max(size.x, size.z) * 1.5
    const cell = 10 ** Math.max(0, Math.ceil(Math.log10(span / 100)))
    const divisions = Math.max(20, Math.ceil(span / cell / 2) * 2)

    const grid = new GridHelper(divisions * cell, divisions, GRID_COLOR, GRID_COLOR)
    grid.position.set(
      Math.round(center.x / cell) * cell,
      bounds.min.y,
      Math.round(center.z / cell) * cell,
    )
    this.replaceGrid(grid)
    this.axes.visible = false
  }

  private replaceGrid(grid: GridHelper) {
    this.scene.remove(this.grid)
    this.grid.dispose()
    this.grid = grid
    this.scene.add(grid)
  }

  private readonly render = () => {
    // 先歸零再 update()：阻尼還沒停時，update() 會觸發 change 並排定下一個畫格。
    this.frameId = 0
    // 拖控制桿時 controls 會停用，這時也不能讓阻尼繼續轉動視角。
    if (this.controls.enabled) this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  private readonly resize = () => {
    const { clientWidth: width, clientHeight: height } = this.container
    if (width === 0 || height === 0) return
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(width, height)
    // setSize 會清空畫布，立刻重畫才不會閃爍。
    this.render()
  }
}

/** 步驟裡不在場景中的物件。只有 GLB 物件可以加入或刪除，所以一定是 GLB 物件。 */
function getDetachedObjects(steps: HistoryStep[]): Object3D[] {
  return [...new Set(steps.map((step) => step.object))].filter((object) => !object.parent)
}

/** 這些 GLB 物件使用的模型，不重複。 */
function getAssets(objects: Object3D[]): GlbAsset[] {
  return [...new Set(objects.map((object) => (object.userData as GlbObjectInfo).asset))]
}

/** 空場景的格線，中央的兩條線顏色較深，配合座標軸標示原點。 */
function createEmptyGrid() {
  return new GridHelper(40, 40, GRID_CENTER_COLOR, GRID_COLOR)
}
