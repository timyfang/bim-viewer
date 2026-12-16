import * as assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { TestScene, type Axis } from './testScene'

describe('拖控制桿', () => {
  test('沒有先停在控制桿上，換一個軸拖曳時物件不會跳開', () => {
    const scene = new TestScene()
    const [wall] = scene.elements
    const pairs: [Axis, Axis][] = [['Y', 'X'], ['Z', 'X'], ['X', 'Y'], ['X', 'Z']]
    for (const mode of ['translate', 'scale'] as const) {
      for (const [previous, axis] of pairs) {
        scene.select(wall, mode)
        const start = scene.findHandle(axis)
        // findHandle 會掃過整個控制桿，最後停留的軸不一定，所以先真的拖一次上一個軸。
        scene.drag(previous, { dx: 0, dy: 0 })
        const before = scene.content
        scene.pointer('pointerdown', start, 1, 5, 'touch')
        assert.ok(scene.isDragging)
        scene.pointer('pointermove', start, 1, 5, 'touch')
        assert.equal(scene.content, before, `${mode}：從 ${previous} 換到 ${axis}`)
        scene.pointer('pointerup', start, 0, 5, 'touch')
      }
    }
  })

  test('漏掉放開按鍵的事件時結束拖曳，視角不會跟著游標轉', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    const { x, y } = scene.findHandle('X')
    const camera = scene.viewer.camera.position.toArray()
    scene.pointer('pointerdown', { x, y }, 1)
    scene.pointer('pointermove', { x: x + 10, y }, 1)
    for (const dx of [40, 80, 120]) scene.pointer('pointermove', { x: x + dx, y }, 0)
    assert.equal(scene.isDragging, false)
    assert.deepEqual(scene.viewer.camera.position.toArray(), camera)
    assert.equal(scene.stepCount.undo, 1)
  })

  test('拖曳中途被取消後，剩下的移動不會變成轉動視角', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    const { x, y } = scene.findHandle('X')
    const camera = scene.viewer.camera.position.toArray()
    scene.pointer('pointerdown', { x, y }, 1)
    scene.pointer('pointermove', { x, y }, 0)
    for (const dx of [20, 40, 60]) scene.pointer('pointermove', { x: x + dx, y }, 1)
    scene.pointer('pointerup', { x: x + 60, y }, 0)
    assert.deepEqual(scene.viewer.camera.position.toArray(), camera)
  })

  test('用手指拖曳時，滑鼠移動不會打斷', () => {
    const drag = (withMouse: boolean) => {
      const scene = new TestScene()
      scene.select(scene.elements[0])
      const { x, y } = scene.findHandle('X')
      scene.pointer('pointerdown', { x, y }, 1, 5, 'touch')
      scene.pointer('pointermove', { x: x + 15, y }, 1, 5, 'touch')
      if (withMouse) scene.pointer('pointermove', { x: x + 200, y: y + 90 }, 0)
      scene.pointer('pointermove', { x: x + 30, y }, 1, 5, 'touch')
      scene.pointer('pointerup', { x: x + 30, y }, 0, 5, 'touch')
      return scene
    }
    const scene = drag(true)
    assert.equal(scene.content, drag(false).content)
    assert.equal(scene.stepCount.undo, 1)
  })

  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    test(`用手指拖曳時，另一根手指的 ${type} 不會結束拖曳`, () => {
      const scene = new TestScene()
      scene.select(scene.elements[0])
      const before = scene.content
      const { x, y } = scene.findHandle('X')
      scene.pointer('pointerdown', { x, y }, 1, 5, 'touch')
      scene.pointer('pointermove', { x: x + 15, y }, 1, 5, 'touch')
      const after15 = scene.content
      scene.pointer('pointerdown', { x: 20, y: 20 }, 1, 6, 'touch')
      scene.pointer(type, { x: 20, y: 20 }, 0, 6, 'touch')
      assert.ok(scene.isDragging)
      scene.pointer('pointermove', { x: x + 45, y }, 1, 5, 'touch')
      assert.notEqual(scene.content, after15)
      scene.pointer(type, { x: x + 45, y }, 0, 5, 'touch')
      assert.equal(scene.isDragging, false)
      assert.equal(scene.stepCount.undo, 1)
      scene.viewer.undo()
      assert.equal(scene.content, before)
    })
  }

  test('轉動視角的手指在拖曳控制桿期間放開，之後單指仍然是轉動', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    const { x, y } = scene.findHandle('X')
    scene.pointer('pointerdown', { x: 20, y: 20 }, 1, 6, 'touch')
    scene.pointer('pointerdown', { x, y }, 1, 5, 'touch')
    assert.ok(scene.isDragging)
    scene.pointer('pointerup', { x: 20, y: 20 }, 0, 6, 'touch')
    scene.pointer('pointerup', { x, y }, 0, 5, 'touch')

    const { controls, camera } = scene.viewer as unknown as {
      controls: { getDistance: () => number; target: { toArray: () => number[] } }
      camera: { position: { toArray: () => number[] } }
    }
    const distance = controls.getDistance()
    const target = String(controls.target.toArray())
    const position = String(camera.position.toArray())
    scene.pointer('pointerdown', { x: 20, y: 20 }, 1, 7, 'touch')
    scene.pointer('pointermove', { x: 80, y: 20 }, 1, 7, 'touch')
    scene.pointer('pointerup', { x: 80, y: 20 }, 0, 7, 'touch')
    assert.notEqual(String(camera.position.toArray()), position)
    assert.equal(String(controls.target.toArray()), target)
    assert.ok(Math.abs(controls.getDistance() - distance) < 1e-9)
  })

  test('按空白處仍然可以轉動視角，而且不算步驟', () => {
    const scene = new TestScene()
    const camera = scene.viewer.camera.position.toArray()
    scene.pointer('pointerdown', { x: 20, y: 20 }, 1)
    scene.pointer('pointermove', { x: 80, y: 20 }, 1)
    scene.pointer('pointerup', { x: 80, y: 20 }, 0)
    assert.notEqual(String(scene.viewer.camera.position.toArray()), String(camera))
    assert.equal(scene.stepCount.undo, 0)
  })
})
