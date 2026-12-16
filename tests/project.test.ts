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
})
