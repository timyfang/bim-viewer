import {
  AxesHelper,
  Color,
  DirectionalLight,
  GridHelper,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/**
 * 管理 three.js 的場景、相機和繪製，不依賴 React。
 *
 * 座標採用 three.js 慣例：Y 軸朝上，單位是公尺。
 * 只在畫面有變動時才繪製，改動場景後要呼叫 requestRender()。
 */
export class Viewer {
  readonly scene = new Scene()
  readonly camera = new PerspectiveCamera(50, 1, 0.1, 2000)

  private readonly renderer: WebGLRenderer
  private readonly controls: OrbitControls
  private readonly grid = new GridHelper(40, 40, 0x8a94a0, 0xc9d0d8)
  private readonly axes = new AxesHelper(2)
  private readonly resizeObserver: ResizeObserver
  private frameId = 0

  /** 瀏覽器無法使用 WebGL 時會拋出錯誤。 */
  constructor(private readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true })
    container.appendChild(this.renderer.domElement)

    this.scene.background = new Color(0xeef1f4)
    const sun = new DirectionalLight(0xffffff, 2)
    sun.position.set(10, 20, 8)
    this.scene.add(new HemisphereLight(0xffffff, 0x9aa5b1, 2), sun, this.grid, this.axes)

    this.camera.position.set(12, 9, 12)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.addEventListener('change', this.requestRender)

    this.resizeObserver = new ResizeObserver(this.resize)
    this.resizeObserver.observe(container)
    this.resize()
  }

  /** 排定在下一個畫格繪製。同一個畫格內呼叫多次只會畫一次。 */
  readonly requestRender = () => {
    if (this.frameId === 0) this.frameId = requestAnimationFrame(this.render)
  }

  dispose() {
    cancelAnimationFrame(this.frameId)
    this.resizeObserver.disconnect()
    this.controls.removeEventListener('change', this.requestRender)
    this.controls.dispose()
    this.grid.dispose()
    this.axes.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private readonly render = () => {
    // 先歸零再 update()：阻尼還沒停時，update() 會觸發 change 並排定下一個畫格。
    this.frameId = 0
    this.controls.update()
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
