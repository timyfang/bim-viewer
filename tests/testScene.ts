import {
  Box3,
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
  type Object3D,
} from 'three'
import type { GlbAsset } from '../src/glb/glbAsset'
import { createIfcModel } from '../src/ifc/ifcModel'
import type { SourceFile } from '../src/sourceFile'
import type { TransformMode } from '../src/viewer/ObjectEditor'
import type { SceneObjectItem } from '../src/viewer/sceneObject'
import { readState } from '../src/viewer/sceneSnapshot'
import { Viewer, type HistoryState, type SelectionTransform } from '../src/viewer/Viewer'
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FakeImageBitmap,
  FakePointerEvent,
  renderFrames,
} from './browser'

export type Axis = 'X' | 'Y' | 'Z'

interface Pixel {
  x: number
  y: number
}

const IFC_SOURCE: SourceFile = { name: 'test.ifc', data: new ArrayBuffer(8) }

/** 兩個方塊當成構件，各自的原點在自己的中心。 */
export function createTestIfcModel(): Group {
  const { position, normal } = new BoxGeometry(2, 2, 2).attributes
  const indices = new BoxGeometry(2, 2, 2).index!
  const createElement = (expressId: number, name: string, center: [number, number, number]) => ({
    expressId,
    type: 'IfcWall',
    name,
    center,
    parts: [
      {
        color: [0.8, 0.8, 0.8, 1] as [number, number, number, number],
        positions: new Float32Array(position.array),
        normals: new Float32Array(normal.array),
        indices: new Uint32Array(indices.array),
      },
    ],
  })
  return createIfcModel([
    createElement(1, '左牆', [-3, 1, 0]),
    createElement(2, '右牆', [3, 1, 0]),
  ])
}

/** 一個有貼圖的 GLB 模型，並記錄每項資源被釋放了幾次。 */
export function createTestAsset(name = 'tree.glb') {
  const bitmap = new FakeImageBitmap()
  const texture = new Texture(bitmap as unknown as HTMLImageElement)
  // glTF 的粗糙度和金屬程度放在同一張貼圖裡，兩個欄位會指向同一個物件。
  const material = new MeshStandardMaterial({
    map: texture,
    roughnessMap: texture,
    metalnessMap: texture,
  })
  const geometry = new BoxGeometry(1, 2, 1)
  const template = new Group().add(new Mesh(geometry, material))
  const asset: GlbAsset = {
    name,
    files: [{ name, data: new TextEncoder().encode(name).buffer as ArrayBuffer }],
    template,
    bounds: new Box3(new Vector3(-0.5, -1, -0.5), new Vector3(0.5, 1, 0.5)),
  }

  const disposed = { geometry: 0, material: 0, texture: 0 }
  geometry.addEventListener('dispose', () => disposed.geometry++)
  material.addEventListener('dispose', () => disposed.material++)
  texture.addEventListener('dispose', () => disposed.texture++)
  /** 每項資源剛好釋放這麼多次。次數大於 0 時，貼圖影像也要關閉。 */
  const isDisposed = (times: number) =>
    Object.values(disposed).every((count) => count === times) && bitmap.closed === times > 0
  return { asset, isDisposed }
}

const openViewers = new Set<Viewer>()

/** 檢視器會監聽共用的 window 和 document，不關閉的話會影響後面的測試。 */
export function closeTestScenes() {
  for (const viewer of openViewers) viewer.dispose()
  openViewers.clear()
}

/** 真正的 Viewer，加上用滑鼠操作它的工具。 */
export class TestScene {
  history: HistoryState = { canUndo: false, canRedo: false }
  objects: SceneObjectItem[] = []
  transform!: SelectionTransform
  /** 介面上顯示的狀態，由通知更新。 */
  unsaved = false
  readonly viewer = new Viewer({ ...CONTAINER } as unknown as HTMLElement, {
    onSelectionChange() {},
    onTransformChange: (transform) => {
      this.transform = transform
    },
    onHistoryChange: (history) => {
      this.history = history
    },
    onObjectsChange: (objects) => {
      this.objects = objects
    },
    onUnsavedChange: (unsaved) => {
      this.unsaved = unsaved
    },
  })

  constructor() {
    openViewers.add(this.viewer)
    this.viewer.setIfcModel(createTestIfcModel(), IFC_SOURCE)
    renderFrames()
  }

  close() {
    openViewers.delete(this.viewer)
    this.viewer.dispose()
  }

  replaceIfc() {
    this.viewer.setIfcModel(createTestIfcModel(), IFC_SOURCE)
    renderFrames()
  }

  get elements(): Object3D[] {
    return this.viewer['ifcModel']!.children
  }

  get glbObjects(): Object3D[] {
    return this.viewer['glbObjects'].children
  }

  get stepCount() {
    return { undo: this.viewer['undoSteps'].length, redo: this.viewer['redoSteps'].length }
  }

  get selection(): Object3D | null {
    return this.viewer['editor'].selection
  }

  get isDragging(): boolean {
    return this.viewer['editor']['transform'].dragging
  }

  /** 場景裡所有物件的位置、旋轉、縮放和是否隱藏。GLB 物件的順序沒有意義，所以先排序。 */
  get content(): string {
    const glbStates = this.glbObjects.map((object) => JSON.stringify(readState(object))).sort()
    return JSON.stringify([this.elements.map(readState), glbStates])
  }

  addGlb(asset: GlbAsset): Object3D {
    this.viewer.addGlb(asset)
    renderFrames()
    return this.glbObjects[this.glbObjects.length - 1]
  }

  select(object: Object3D, mode: TransformMode = 'translate') {
    this.viewer.setTransformMode(mode)
    this.viewer['editor'].select(object)
    renderFrames()
  }

  pointer(type: string, { x, y }: Pixel, buttons: number, pointerId = 1, pointerType = 'mouse') {
    const event = new FakePointerEvent(type, { x, y, buttons, pointerId, pointerType })
    this.viewer['renderer'].domElement.dispatchEvent(event)
    renderFrames()
  }

  /** 找出控制桿上某個軸的位置，再把游標移開，讓後面的操作從沒有停留的狀態開始。 */
  findHandle(axis: Axis): Pixel {
    renderFrames()
    const center = this.toPixel(this.selection!.position)
    const transform = this.viewer['editor']['transform']
    const found: Pixel[] = []
    for (let dx = -150; dx <= 150; dx += 6) {
      for (let dy = -150; dy <= 150; dy += 6) {
        const pixel = { x: center.x + dx, y: center.y + dy }
        this.pointer('pointermove', pixel, 0)
        if (transform.axis === axis) found.push(pixel)
      }
    }
    if (found.length === 0) throw new Error(`畫面上找不到 ${axis} 軸的控制桿`)
    this.pointer('pointermove', { x: 1, y: 1 }, 0)
    // 取離中心最遠的，避開中央重疊的其他控制桿。
    const distance = ({ x, y }: Pixel) => Math.hypot(x - center.x, y - center.y)
    return found.reduce((best, pixel) => (distance(pixel) > distance(best) ? pixel : best))
  }

  /** 按住控制桿，分成好幾次移動，最後放開。 */
  drag(axis: Axis, { dx = 40, dy = 25, moves = 8 } = {}) {
    const start = this.findHandle(axis)
    const at = (ratio: number) => ({ x: start.x + dx * ratio, y: start.y + dy * ratio })
    this.pointer('pointerdown', start, 1)
    for (let i = 1; i <= moves; i++) this.pointer('pointermove', at(i / moves), 1)
    this.pointer('pointerup', at(1), 0)
  }

  toPixel(point: Vector3): Pixel {
    const { x, y } = point.clone().project(this.viewer.camera)
    return { x: ((x + 1) / 2) * CANVAS_WIDTH, y: ((1 - y) / 2) * CANVAS_HEIGHT }
  }
}

const CONTAINER = { clientWidth: CANVAS_WIDTH, clientHeight: CANVAS_HEIGHT, appendChild() {} }
