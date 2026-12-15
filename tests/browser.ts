/** Node 沒有的瀏覽器介面，只做測試需要的部分。 */

export const CANVAS_WIDTH = 800
export const CANVAS_HEIGHT = 600

interface PointerOptions {
  x: number
  y: number
  buttons: number
  pointerId?: number
  pointerType?: string
}

export class FakePointerEvent extends Event {
  readonly clientX: number
  readonly clientY: number
  readonly pageX: number
  readonly pageY: number
  readonly buttons: number
  readonly button: number
  readonly pointerId: number
  readonly pointerType: string
  readonly isPrimary = true
  stopped = false

  constructor(type: string, { x, y, buttons, pointerId = 1, pointerType = 'mouse' }: PointerOptions) {
    super(type)
    this.clientX = this.pageX = x
    this.clientY = this.pageY = y
    this.buttons = buttons
    this.button = type === 'pointermove' ? -1 : 0
    this.pointerId = pointerId
    this.pointerType = pointerType
  }

  override stopImmediatePropagation() {
    super.stopImmediatePropagation()
    this.stopped = true
  }
}

class FakeDocument extends EventTarget {
  readonly pointerLockElement = null
}

const fakeDocument = new FakeDocument()

export class FakeCanvas extends EventTarget {
  readonly style = {}
  readonly clientWidth = CANVAS_WIDTH
  readonly clientHeight = CANVAS_HEIGHT
  readonly ownerDocument = fakeDocument

  /** Node 的事件不會往上傳，OrbitControls 又是在 document 上監聽移動，所以要自己傳。 */
  override dispatchEvent(event: Event): boolean {
    super.dispatchEvent(event)
    if (!(event instanceof FakePointerEvent && event.stopped)) fakeDocument.dispatchEvent(event)
    return true
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: CANVAS_WIDTH, height: CANVAS_HEIGHT }
  }

  getRootNode() {
    return fakeDocument
  }

  setPointerCapture() {}
  releasePointerCapture() {}
  remove() {}
}

export class FakeImageBitmap {
  closed = false

  close() {
    this.closed = true
  }
}

let frameCallbacks: (() => void)[] = []

/** 執行排定的繪製。視角的阻尼會一直排定下一個畫格，所以跑到停下來為止。 */
export function renderFrames() {
  for (let i = 0; i < 1000 && frameCallbacks.length > 0; i++) {
    const callbacks = frameCallbacks
    frameCallbacks = []
    for (const callback of callbacks) callback()
  }
}

Object.assign(globalThis, {
  window: Object.assign(new EventTarget(), { devicePixelRatio: 1 }),
  document: fakeDocument,
  Element: class {},
  ImageBitmap: FakeImageBitmap,
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  requestAnimationFrame: (callback: () => void) => frameCallbacks.push(callback),
  cancelAnimationFrame() {
    frameCallbacks = []
  },
})
