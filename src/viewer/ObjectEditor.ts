import {
  MathUtils,
  Raycaster,
  Vector2,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
} from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { highlight } from './highlight'

export type TransformMode = 'translate' | 'rotate' | 'scale'

/** 按下後移動超過這個距離（像素）就是拖曳，不是點選。 */
const CLICK_TOLERANCE = 5
/** 縮放控制桿拉過中心時，比例會變成零或負數，物件會消失或翻面。 */
const MIN_SCALE = 0.01
/** 從控制桿正中心開始拖曳時，除以接近零的距離，比例會暴增到 10 的 13 次方。 */
const MAX_SCALE = 100
const POINTER_EVENTS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'lostpointercapture',
] as const

interface ObjectEditorOptions {
  scene: Scene
  camera: PerspectiveCamera
  canvas: HTMLCanvasElement
  orbit: OrbitControls
  requestRender: () => void
  onSelectionChange: (object: Object3D | null) => void
  /** 使用者開始拖控制桿或拉桿，物件還沒有改變。 */
  onDragStart: (object: Object3D) => void
  /** 使用者用控制桿或拉桿改變了物件。拖曳過程中會連續觸發。 */
  onObjectChange: () => void
  onDragEnd: () => void
  /** 使用者按下刪除鍵。能不能刪除由外部決定。 */
  onDeleteKey: () => void
}

/** 點選物件，並用控制桿移動、旋轉、縮放。 */
export class ObjectEditor {
  /** 這些物件的直接子物件可以選取，例如 IFC 模型底下的每個構件。 */
  readonly containers = new Set<Object3D>()

  private readonly options: ObjectEditorOptions
  private readonly transform: TransformControls
  private readonly raycaster = new Raycaster()
  private selected: Object3D | null = null
  private removeHighlight: (() => void) | null = null
  private pressedAt: Vector2 | null = null
  /** 正在拖控制桿的滑鼠、觸控或觸控筆。 */
  private dragPointerId: number | null = null
  private enabled = true
  /** 正在用拉桿縮放。 */
  private scaling = false

  constructor(options: ObjectEditorOptions) {
    this.options = options
    const { scene, camera, canvas, orbit, requestRender } = options

    // 這些要在 TransformControls 之前註冊，比它先處理。
    for (const type of POINTER_EVENTS) canvas.addEventListener(type, this.ignoreOtherPointers, true)
    canvas.addEventListener('pointerdown', this.alignDragPlane, true)
    this.transform = new TransformControls(camera, canvas)
    // 依照 BIM 的習慣，紅、綠、藍是 X、Y、Z，藍色朝上。three.js 朝上的是 Y 軸。
    this.transform.setColors(0xff0000, 0x0000ff, 0x00ff00, 0xffff00)
    this.transform.addEventListener('change', requestRender)
    this.transform.addEventListener('dragging-changed', ({ value }) => {
      orbit.enabled = !value
      if (value) {
        // 可能還按著方向鍵調整拉桿。先結束那一步，它的起點才不會被這次拖曳蓋掉。
        this.finishScaling()
        if (this.selected) options.onDragStart(this.selected)
      } else {
        this.dragPointerId = null
        options.onDragEnd()
      }
    })
    this.transform.addEventListener('objectChange', () => {
      if (this.transform.getMode() === 'scale') this.limitScale()
      options.onObjectChange()
    })
    scene.add(this.transform.getHelper())

    // 要在 TransformControls 之後註冊，才能知道這次按下的是不是控制桿。
    canvas.addEventListener('pointerdown', this.handlePointerDown)
    canvas.addEventListener('pointermove', this.handlePointerMove)
    canvas.addEventListener('pointerup', this.handlePointerUp)
    canvas.addEventListener('pointercancel', this.handlePointerLost)
    canvas.addEventListener('lostpointercapture', this.handlePointerLost)
    window.addEventListener('keydown', this.handleKeyDown)
  }

  get selection(): Object3D | null {
    return this.selected
  }

  /** 停用、正在拖控制桿或拉桿時是 false，這時不能從別的地方改變物件。 */
  get isReady(): boolean {
    return this.enabled && !this.transform.dragging && !this.scaling
  }

  /** 停用時取消選取，並且不能選取或編輯物件，但仍然可以轉動視角。 */
  setEnabled(enabled: boolean) {
    if (!enabled) {
      this.pressedAt = null
      this.select(null)
    }
    this.enabled = enabled
  }

  setMode(mode: TransformMode) {
    // 拉桿只在縮放時顯示，換成其他操作方式後就收不到放開的事件。
    this.finishScaling()
    this.transform.setMode(mode)
  }

  /** 把選取的物件等比例縮放到 target 倍。可以連續呼叫，結束時要呼叫 finishScaling()。 */
  scaleTo(target: number) {
    const object = this.selected
    if (!object || (!this.scaling && !this.isReady)) return
    if (!this.scaling) {
      this.scaling = true
      this.options.onDragStart(object)
    }
    // 各方向的倍率可能不同，一起限制才不會改變比例。
    const values = object.scale.toArray()
    const factor = MathUtils.clamp(
      target / getAverageScale(object),
      MIN_SCALE / Math.min(...values),
      MAX_SCALE / Math.max(...values),
    )
    object.scale.multiplyScalar(factor)
    this.limitScale()
    this.options.onObjectChange()
    this.options.requestRender()
  }

  readonly finishScaling = () => {
    if (!this.scaling) return
    this.scaling = false
    this.options.onDragEnd()
  }

  select(object: Object3D | null) {
    if (object === this.selected) return
    // 觸控時可以一邊拖一邊按按鈕，換物件前要先結束拖曳。
    this.cancelDrag()
    this.finishScaling()
    this.removeHighlight?.()
    this.selected = object
    if (object) {
      this.removeHighlight = highlight(object)
      this.transform.attach(object)
    } else {
      this.removeHighlight = null
      this.transform.detach()
    }
    this.options.onSelectionChange(object)
    this.options.requestRender()
  }

  dispose() {
    this.select(null)
    const { canvas, scene } = this.options
    for (const type of POINTER_EVENTS) canvas.removeEventListener(type, this.ignoreOtherPointers, true)
    canvas.removeEventListener('pointerdown', this.alignDragPlane, true)
    canvas.removeEventListener('pointerdown', this.handlePointerDown)
    canvas.removeEventListener('pointermove', this.handlePointerMove)
    canvas.removeEventListener('pointerup', this.handlePointerUp)
    canvas.removeEventListener('pointercancel', this.handlePointerLost)
    canvas.removeEventListener('lostpointercapture', this.handlePointerLost)
    window.removeEventListener('keydown', this.handleKeyDown)
    scene.remove(this.transform.getHelper())
    this.transform.dispose()
  }

  /**
   * TransformControls 用一個平面計算拖曳距離，但游標停在控制桿上、畫面重繪後，平面才會轉到那個軸的方向。
   * 觸控沒有停留，按下時平面還是上一次的方向，物件會瞬間跳開。所以按下時先判定軸向並更新平面。
   */
  private readonly alignDragPlane = (event: PointerEvent) => {
    const { x, y } = this.getPointer(event)
    // 型別定義寫成 PointerEvent，實際上要傳的是換算過的座標。
    this.transform.pointerHover({ x, y, button: event.button } as unknown as PointerEvent)
    this.transform.getHelper().updateMatrixWorld()
  }

  /**
   * 拖控制桿時只跟隨開始拖曳的指標。例如用手指拖的時候，另一根手指放開或滑鼠移動都不能打斷它。
   * 事件本身不擋下，因為另一根手指可能正在轉動視角，OrbitControls 要知道它放開了。
   */
  private readonly ignoreOtherPointers = (event: PointerEvent) => {
    this.transform.enabled = !this.isOtherPointer(event)
  }

  private isOtherPointer({ pointerId }: PointerEvent): boolean {
    return this.transform.dragging && pointerId !== this.dragPointerId
  }

  private readonly handlePointerDown = (event: PointerEvent) => {
    if (this.transform.dragging) this.dragPointerId ??= event.pointerId
    const canPick =
      this.enabled && event.isPrimary && event.button === 0 && !this.transform.dragging
    this.pressedAt = canPick ? new Vector2(event.clientX, event.clientY) : null
  }

  private readonly handlePointerMove = (event: PointerEvent) => {
    // 在視窗外放開按鍵時，可能收不到 pointerup。
    if (event.buttons === 0) this.handlePointerLost(event)
    if (!this.pressedAt) return
    const distance = this.pressedAt.distanceTo(new Vector2(event.clientX, event.clientY))
    if (distance > CLICK_TOLERANCE) this.pressedAt = null
  }

  private readonly handlePointerUp = (event: PointerEvent) => {
    if (!this.pressedAt) return
    this.pressedAt = null
    this.select(this.pick(event))
  }

  /**
   * 系統中斷指標操作時不會有 pointerup，TransformControls 也沒有處理這種情況。
   * 不結束拖曳的話，視角會一直鎖住，物件也會繼續跟著游標移動。
   */
  private readonly handlePointerLost = (event: PointerEvent) => {
    if (!this.isOtherPointer(event)) this.cancelDrag()
  }

  private cancelDrag() {
    this.pressedAt = null
    if (this.transform.dragging) this.transform.pointerUp(null)
  }

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    if (!this.selected || !this.isReady) return
    // 這些按鍵是給對話框或文字欄位的，在欄位裡按 Backspace 不能刪除物件。
    const { target } = event
    if (target instanceof Element && target.closest('dialog, input[type="text"]')) return
    if (event.key === 'Escape') this.select(null)
    // Mac 鍵盤的刪除鍵是 Backspace。
    if (event.key === 'Delete' || event.key === 'Backspace') this.options.onDeleteKey()
  }

  private limitScale() {
    const limit = (value: number) =>
      Number.isNaN(value) ? 1 : MathUtils.clamp(value, MIN_SCALE, MAX_SCALE)
    const scale = this.selected?.scale
    scale?.set(limit(scale.x), limit(scale.y), limit(scale.z))
  }

  /** 游標在畫布上的位置，左下角是 (-1, -1)，右上角是 (1, 1)。 */
  private getPointer(event: PointerEvent): Vector2 {
    const bounds = this.options.canvas.getBoundingClientRect()
    return new Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    )
  }

  /** 找出游標下最前面的可選取物件。 */
  private pick(event: PointerEvent): Object3D | null {
    const { canvas, camera, orbit } = this.options
    this.raycaster.setFromCamera(this.getPointer(event), camera)
    // 線和點沒有面積，需要容許誤差。three.js 預設是 1 公尺，拉近時離很遠也會選到。
    const viewHeight = 2 * orbit.getDistance() * Math.tan(MathUtils.degToRad(camera.fov / 2))
    const tolerance = (viewHeight / canvas.clientHeight) * CLICK_TOLERANCE
    this.raycaster.params.Line.threshold = tolerance
    this.raycaster.params.Points.threshold = tolerance
    // Raycaster 不會略過隱藏的物件。
    const candidates = [...this.containers].flatMap(({ children }) =>
      children.filter((child) => child.visible),
    )
    const [hit] = this.raycaster.intersectObjects(candidates, true)

    let object: Object3D | null = hit?.object ?? null
    while (object?.parent && !this.containers.has(object.parent)) object = object.parent
    return object
  }
}

/** 三個方向的平均倍率。等比例縮放過的物件，就是它的倍率。 */
export function getAverageScale({ scale }: Object3D): number {
  return Math.cbrt(scale.x * scale.y * scale.z)
}
