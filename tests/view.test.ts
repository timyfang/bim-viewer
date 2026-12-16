import * as assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { createTestAsset, createTestIfcModel, TestScene } from './testScene'

/** 按住空白處拖曳，轉動視角。 */
function turn(scene: TestScene) {
  scene.pointer('pointerdown', { x: 20, y: 20 }, 1)
  scene.pointer('pointermove', { x: 160, y: 60 }, 1)
  scene.pointer('pointerup', { x: 160, y: 60 }, 0)
}

const getCamera = ({ viewer }: TestScene) => {
  const { position, target, clip } = viewer.takeSnapshot().camera
  // 來回計算會有極小的誤差。
  return [...position, ...target, ...clip!].map((value) => value.toFixed(9))
}

describe('重設視角', () => {
  test('回到載入 IFC 時的視角，之後加入的 GLB 不影響', () => {
    const scene = new TestScene()
    const home = getCamera(scene)
    scene.addGlb(createTestAsset().asset)
    turn(scene)
    assert.notEqual(String(getCamera(scene)), String(home))
    scene.viewer.resetView()
    assert.deepEqual(getCamera(scene), home)
  })

  test('開啟專案後，回到專案記錄的視角', () => {
    const scene = new TestScene()
    turn(scene)
    const saved = getCamera(scene)
    scene.viewer.restoreScene(scene.viewer.takeSnapshot(), createTestIfcModel())
    assert.deepEqual(getCamera(scene), saved)
    turn(scene)
    scene.viewer.resetView()
    assert.deepEqual(getCamera(scene), saved)
  })

  test('不算步驟，也不會變成未儲存', () => {
    const scene = new TestScene()
    turn(scene)
    scene.viewer.resetView()
    assert.deepEqual(scene.stepCount, { undo: 0, redo: 0 })
    assert.equal(scene.unsaved, false)
  })
})
