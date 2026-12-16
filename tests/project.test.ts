import * as assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { parseManifest } from '../src/project/manifest'
import { createTestAsset, TestScene } from './testScene'

describe('專案檔', () => {
  test('多出來的欄位不會影響還原', () => {
    const scene = new TestScene()
    const { asset } = createTestAsset()
    scene.addGlb(asset)
    const { camera } = scene.viewer.takeSnapshot()
    const manifest = parseManifest(
      JSON.stringify({
        format: 'bim-viewer-project',
        version: 2,
        ifc: null,
        glbAssets: [{ files: ['glb/1/tree.glb'] }],
        glbObjects: [{ asset: 0, position: [1, 2, 3], rotation: [0, 0, 0, 1], scale: [1, 1, 1] }],
        // 範例模型用 bounds 指定視角，專案檔裡的不能被當成同一種。
        camera: { ...camera, bounds: {}, direction: {} },
      }),
    )
    scene.viewer.restoreScene(
      {
        ifc: null,
        glbObjects: manifest.glbObjects.map((object) => ({ ...object, asset })),
        camera: manifest.camera,
      },
      null,
    )
    assert.deepEqual(scene.viewer.takeSnapshot().camera, camera)
  })

  test('物件移到極遠的地方後，存檔的相機仍然是有效的數值', () => {
    const scene = new TestScene()
    const [wall] = scene.elements
    for (const x of [1e200, 1e308]) {
      scene.select(wall)
      scene.viewer.moveSelectionTo([x, 0, 0])
      scene.viewer.selectObject(wall.id)
      const { camera } = scene.viewer.takeSnapshot()
      assert.ok([...camera.position, ...camera.target].every(Number.isFinite), String(x))
      // 復原後可以從清單找回物件。
      scene.viewer.undo()
      scene.viewer.selectObject(wall.id)
      const { x: pixelX, y: pixelY } = scene.toPixel(wall.position)
      assert.ok(pixelX > 0 && pixelX < 800 && pixelY > 0 && pixelY < 600)
    }
  })
})
