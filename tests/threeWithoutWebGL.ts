import { Texture, type Camera, type Scene } from 'three'
import { FakeCanvas } from './browser'

// Node 沒有 WebGL。下面兩個類別會取代 three.js 的同名類別，其他都是原本的 three.js。
export * from 'three'

/** 不畫出任何東西，但和真正的 WebGLRenderer 一樣，繪製時會更新所有物件的矩陣。 */
export class WebGLRenderer {
  readonly domElement = new FakeCanvas()

  render(scene: Scene, camera: Camera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
  }

  setPixelRatio() {}
  setSize() {}
  dispose() {}
}

export class PMREMGenerator {
  fromScene() {
    return { texture: new Texture(), dispose() {} }
  }

  dispose() {}
}
