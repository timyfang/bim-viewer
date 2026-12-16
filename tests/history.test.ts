import * as assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Mesh, type MeshStandardMaterial } from 'three'
import type { GlbAsset } from '../src/glb/glbAsset'
import { isCtrlShortcut } from '../src/useCtrlShortcut'
import { createTestAsset, createTestIfcModel, TestScene } from './testScene'

/**
 * 確認是同一個物件。assert.equal 失敗時會展開整個物件比對差異，
 * three.js 的物件互相引用，會花非常久。
 */
function assertSame(actual: object | null | undefined, expected: object | null) {
  assert.ok(actual === expected, '不是同一個物件')
}

/** 執行一個操作，確認只產生一個步驟，而且可以完全復原和重做。 */
function assertOneStep(scene: TestScene, act: () => void) {
  const before = scene.content
  const { undo } = scene.stepCount
  act()
  const after = scene.content
  assert.notEqual(after, before, '操作要有改變內容')
  assert.deepEqual(scene.stepCount, { undo: undo + 1, redo: 0 })

  scene.viewer.undo()
  assert.equal(scene.content, before, '復原後要和操作前完全相同')
  assert.deepEqual(scene.stepCount, { undo, redo: 1 })

  scene.viewer.redo()
  assert.equal(scene.content, after, '重做後要和操作後完全相同')
  assert.deepEqual(scene.stepCount, { undo: undo + 1, redo: 0 })
}

describe('每種操作都算一個步驟，可以復原和重做', () => {
  for (const [name, mode, axis] of [
    ['移動', 'translate', 'X'],
    ['旋轉', 'rotate', 'Y'],
    ['縮放', 'scale', 'Y'],
  ] as const) {
    test(`拖控制桿${name} IFC 構件，移動很多次仍然只算一個步驟`, () => {
      const scene = new TestScene()
      scene.select(scene.elements[0], mode)
      assertOneStep(scene, () => scene.drag(axis, { moves: 30 }))
    })

    test(`拖控制桿${name} GLB 物件`, () => {
      const scene = new TestScene()
      scene.select(scene.addGlb(createTestAsset().asset), mode)
      assertOneStep(scene, () => scene.drag(axis))
    })
  }

  test('用拉桿縮放，連續改變很多次仍然只算一個步驟', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0], 'scale')
    assertOneStep(scene, () => {
      for (const scale of [1.2, 1.5, 0.7, 0.4]) scene.viewer.scaleSelection(scale)
      scene.viewer.finishScaling()
    })
  })

  test('還在用方向鍵調整拉桿時按下控制桿，兩段各算一個步驟', () => {
    const scene = new TestScene()
    const [wall, other] = scene.elements
    scene.viewer.setHidden(other.id, true)
    scene.select(wall, 'scale')
    const { x, y } = scene.findHandle('Y')
    const before = scene.content
    scene.viewer.scaleSelection(1.5)
    const between = scene.content
    scene.pointer('pointerdown', { x, y }, 1)
    // 按下控制桿時，拉桿會失去焦點。
    scene.viewer.finishScaling()
    scene.pointer('pointermove', { x, y: y - 40 }, 1)
    scene.pointer('pointerup', { x, y: y - 40 }, 0)
    assert.notEqual(scene.content, between)
    scene.viewer.undo()
    assert.equal(scene.content, between)
    scene.viewer.undo()
    assert.equal(scene.content, before)
    assert.deepEqual(scene.stepCount, { undo: 1, redo: 2 })
  })

  test('用鍵盤調整拉桿時，滑鼠經過 3D 畫面不會拆成兩個步驟', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0], 'scale')
    assertOneStep(scene, () => {
      scene.viewer.scaleSelection(1.2)
      scene.pointer('pointermove', { x: 20, y: 20 }, 0)
      scene.viewer.scaleSelection(1.5)
      scene.viewer.finishScaling()
    })
  })

  test('拉桿還沒放開就換操作方式或換物件，會結束那一步', () => {
    const scene = new TestScene()
    const [wall, other] = scene.elements
    for (const interrupt of [
      () => scene.viewer.setTransformMode('translate'),
      () => scene.viewer['editor'].select(other),
    ]) {
      scene.select(wall, 'scale')
      assertOneStep(scene, () => {
        scene.viewer.scaleSelection(wall.scale.x * 1.2)
        interrupt()
      })
    }
  })

  test('輸入座標', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    assertOneStep(scene, () => scene.viewer.moveSelectionTo([1.5, -2, 4]))
  })

  test('輸入角度', () => {
    const scene = new TestScene()
    const [wall] = scene.elements
    scene.select(wall, 'rotate')
    assertOneStep(scene, () => scene.viewer.rotateSelectionTo([0, 0, 90]))
    // IFC 的 Z 軸是 three.js 的 Y 軸。
    assert.ok(Math.abs(wall.rotation.y - Math.PI / 2) < 1e-9)
    const { undo } = scene.stepCount
    scene.viewer.rotateSelectionTo([0, 0, 90])
    assert.equal(scene.stepCount.undo, undo, '角度相同時不算步驟')
  })

  test('輸入各方向的大小', () => {
    const scene = new TestScene()
    const [wall] = scene.elements
    scene.select(wall, 'scale')
    assertOneStep(scene, () => scene.viewer.scaleSelectionTo([1, 2, 3]))
    // IFC 的 Z 是高度，對應 three.js 的 Y。
    assert.deepEqual(wall.scale.toArray(), [1, 3, 2])
    assert.deepEqual(scene.transform.scale, [1, 2, 3])
  })

  test('加入 GLB', () => {
    const scene = new TestScene()
    assertOneStep(scene, () => scene.addGlb(createTestAsset().asset))
  })

  test('刪除 GLB', () => {
    const scene = new TestScene()
    const tree = scene.addGlb(createTestAsset().asset)
    assertOneStep(scene, () => scene.viewer.deleteObject(tree.id))
  })

  test('隱藏和顯示構件', () => {
    const scene = new TestScene()
    const [wall] = scene.elements
    assertOneStep(scene, () => scene.viewer.setHidden(wall.id, true))
    assert.equal(wall.visible, false)
    assert.equal(scene.objects.find(({ id }) => id === wall.id)?.hidden, true)
    assertOneStep(scene, () => scene.viewer.setHidden(wall.id, false))
  })

  test('按了控制桿但沒有拖動，不算步驟', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    scene.drag('X', { dx: 0, dy: 0 })
    assert.deepEqual(scene.stepCount, { undo: 0, redo: 0 })
  })
})

describe('步驟的順序', () => {
  test('復原後做新的編輯，原本的步驟不能再重做', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    scene.viewer.undo()
    assert.deepEqual(scene.history, { canUndo: false, canRedo: true })
    scene.viewer.moveSelectionTo([2, 0, 0])
    assert.deepEqual(scene.history, { canUndo: true, canRedo: false })
    const { content } = scene
    scene.viewer.redo()
    assert.equal(scene.content, content)
  })

  test('沒有步驟時，復原和重做不會改變任何東西', () => {
    const scene = new TestScene()
    const { content } = scene
    scene.viewer.undo()
    scene.viewer.redo()
    assert.equal(scene.content, content)
    assert.deepEqual(scene.history, { canUndo: false, canRedo: false })
  })

  test('拖曳途中和載入檔案期間不能復原', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    const start = scene.findHandle('X')
    scene.pointer('pointerdown', start, 1)
    scene.pointer('pointermove', { x: start.x + 30, y: start.y }, 1)
    const { content } = scene
    scene.viewer.undo()
    assert.equal(scene.content, content)
    scene.pointer('pointerup', { x: start.x + 30, y: start.y }, 0)

    scene.viewer.setEditable(false)
    scene.viewer.undo()
    assert.equal(scene.content, content)
    scene.viewer.setEditable(true)
    scene.viewer.undo()
    assert.notEqual(scene.content, content)
  })

  test('復原和重做時選取受影響的物件，隱藏或移除時取消選取', () => {
    const scene = new TestScene()
    const [left, right] = scene.elements
    scene.select(left)
    scene.viewer.moveSelectionTo([1, 0, 0])
    scene.select(right)
    scene.viewer.undo()
    assertSame(scene.selection, left)
    scene.viewer.setHidden(left.id, true)
    assertSame(scene.selection, null)
    scene.viewer.undo()
    assertSame(scene.selection, left)
    scene.viewer.redo()
    assertSame(scene.selection, null)
  })

  test('隨機操作 500 次，每一步的內容和未儲存的標示都正確', () => {
    const scene = new TestScene()
    const { asset } = createTestAsset()
    const states = [scene.content]
    let current = 0
    let dropped = 0
    let seed = 20261215
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]

    const actions = {
      add: () => scene.glbObjects.length < 5 && scene.addGlb(asset),
      remove: () => scene.glbObjects.length > 0 && scene.viewer.deleteObject(pick(scene.glbObjects).id),
      hide: () => {
        const { id, hidden } = pick(scene.objects)
        scene.viewer.setHidden(id, !hidden)
      },
      move: () => {
        scene.viewer.selectObject(pick(scene.objects).id)
        scene.viewer.moveSelectionTo([random() * 10, random() * 10, random() * 10])
      },
      scale: () => {
        scene.viewer.selectObject(pick(scene.objects).id)
        scene.viewer.scaleSelection(0.5 + random())
        scene.viewer.finishScaling()
      },
    }
    for (let i = 0; i < 500; i++) {
      const roll = random()
      if (roll < 0.25) {
        scene.viewer.undo()
        current = Math.max(0, current - 1)
      } else if (roll < 0.4) {
        scene.viewer.redo()
        current = Math.min(states.length - 1, current + 1)
      } else {
        pick(Object.values(actions))()
        if (scene.content !== states[current]) {
          states.splice(++current, Infinity, scene.content)
          // 只保留最近 100 步。
          if (current > 100) {
            states.shift()
            current--
            dropped++
          }
        }
      }
      assert.equal(scene.content, states[current], `第 ${i + 1} 次操作`)
      assert.deepEqual(scene.stepCount, { undo: current, redo: states.length - 1 - current })
      if (random() < 0.1) scene.viewer.markSaved(scene.viewer.version)
      assert.equal(scene.unsaved, scene.viewer.hasUnsavedChanges)
    }
    assert.ok(dropped > 0, '要超過步驟的上限')

    while (current > 0) {
      scene.viewer.undo()
      assert.equal(scene.content, states[--current])
    }
    while (current < states.length - 1) {
      scene.viewer.redo()
      assert.equal(scene.content, states[++current])
    }
  })
})

describe('取代場景時清空步驟', () => {
  /** 復原和重做兩邊都有步驟。 */
  function createSceneWithSteps() {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    scene.viewer.moveSelectionTo([2, 0, 0])
    scene.viewer.undo()
    assert.deepEqual(scene.history, { canUndo: true, canRedo: true })
    return scene
  }

  function assertNoSteps(scene: TestScene) {
    assert.deepEqual(scene.history, { canUndo: false, canRedo: false })
    const { content } = scene
    scene.viewer.undo()
    scene.viewer.redo()
    assert.equal(scene.content, content)
  }

  test('載入新的 IFC', () => {
    const scene = createSceneWithSteps()
    scene.replaceIfc()
    assertNoSteps(scene)
  })

  test('開啟專案', () => {
    const scene = createSceneWithSteps()
    scene.addGlb(createTestAsset().asset)
    scene.viewer.setHidden(scene.elements[1].id, true)
    const { content } = scene
    scene.viewer.restoreScene(scene.viewer.takeSnapshot(), createTestIfcModel())
    assert.equal(scene.content, content, '開啟後的內容要和存檔時相同')
    assertNoSteps(scene)
    assert.equal(scene.viewer.hasUnsavedChanges, false)
  })
})

describe('未儲存的提醒', () => {
  const save = ({ viewer }: TestScene) => viewer.markSaved(viewer.version)

  test('復原到存檔時的狀態就不再提醒，重做後又會提醒', () => {
    const scene = new TestScene()
    const tree = scene.addGlb(createTestAsset().asset)
    save(scene)
    assert.equal(scene.viewer.hasUnsavedChanges, false)

    const edits = [
      () => {
        scene.select(scene.elements[0])
        scene.drag('X')
      },
      () => scene.viewer.setHidden(scene.elements[1].id, true),
      () => scene.viewer.deleteObject(tree.id),
    ]
    for (const edit of edits) {
      edit()
      assert.equal(scene.viewer.hasUnsavedChanges, true)
    }
    for (let left = edits.length - 1; left >= 0; left--) {
      scene.viewer.undo()
      assert.equal(scene.viewer.hasUnsavedChanges, left > 0)
    }
    for (const _ of edits) {
      scene.viewer.redo()
      assert.equal(scene.viewer.hasUnsavedChanges, true)
    }
  })

  test('復原到存檔之前會提醒，重做回存檔時的狀態就不再提醒', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    save(scene)
    scene.viewer.undo()
    assert.equal(scene.viewer.hasUnsavedChanges, true)
    scene.viewer.redo()
    assert.equal(scene.viewer.hasUnsavedChanges, false)
  })

  test('復原後做不同的編輯，不會被誤認為已經儲存', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    save(scene)
    scene.viewer.undo()
    scene.viewer.moveSelectionTo([9, 0, 0])
    assert.equal(scene.viewer.hasUnsavedChanges, true)
    scene.viewer.undo()
    assert.equal(scene.viewer.hasUnsavedChanges, true)
  })

  test('介面上的標示隨著編輯、存檔、復原和開啟專案更新', () => {
    const scene = new TestScene()
    assert.equal(scene.unsaved, false, '剛載入的 IFC 不用提醒')
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    assert.equal(scene.unsaved, true)
    save(scene)
    assert.equal(scene.unsaved, false)
    scene.viewer.undo()
    assert.equal(scene.unsaved, true)
    scene.viewer.redo()
    assert.equal(scene.unsaved, false)
    scene.viewer.scaleSelection(2)
    assert.equal(scene.unsaved, true, '拖曳途中就要更新')
    scene.viewer.scaleSelection(1)
    scene.viewer.finishScaling()
    assert.equal(scene.unsaved, false)
    scene.viewer.moveSelectionTo([2, 0, 0])
    scene.viewer.restoreScene(scene.viewer.takeSnapshot(), createTestIfcModel())
    assert.equal(scene.unsaved, false)
  })

  for (const [name, mode, axis] of [
    ['移動', 'translate', 'X'],
    ['旋轉', 'rotate', 'Y'],
    ['縮放', 'scale', 'Y'],
  ] as const) {
    test(`拖控制桿${name}，拖回原位才放開，不算步驟也不提醒`, () => {
      const scene = new TestScene()
      const [wall, other] = scene.elements
      // 不是整數的數值，來回計算後會有極小的誤差。
      wall.position.set(-3.1000001, 1.1, 0.3)
      wall.rotation.y = 0.3
      wall.scale.setScalar(1.1)
      save(scene)
      const { content } = scene
      scene.select(wall, mode)
      const { x, y } = scene.findHandle(axis)
      scene.pointer('pointerdown', { x, y }, 1)
      for (const d of [10, 30, 17, 0]) scene.pointer('pointermove', { x: x + d, y: y + d }, 1)
      scene.pointer('pointerup', { x, y }, 0)
      assert.equal(scene.content, content)
      assert.deepEqual(scene.stepCount, { undo: 0, redo: 0 })
      assert.equal(scene.viewer.hasUnsavedChanges, false)

      scene.viewer.setHidden(other.id, true)
      scene.viewer.undo()
      assert.equal(scene.viewer.hasUnsavedChanges, false)
    })
  }

  test('拉桿拖回原本的大小才放開，不算步驟也不提醒', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0], 'scale')
    for (const start of [1, 10 ** 0.18, 10 ** -0.37]) {
      scene.viewer.scaleSelection(start)
      scene.viewer.finishScaling()
      save(scene)
      const { content, stepCount } = scene
      for (const value of [1.5, 3.3, 10, 0.7, start]) scene.viewer.scaleSelection(value)
      scene.viewer.finishScaling()
      assert.equal(scene.content, content)
      assert.deepEqual(scene.stepCount, stepCount)
      assert.equal(scene.viewer.hasUnsavedChanges, false)
    }
  })

  test('拖曳途中存檔，拖回原位後仍然提醒', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0], 'scale')
    scene.viewer.scaleSelection(2)
    save(scene)
    scene.viewer.scaleSelection(1)
    scene.viewer.finishScaling()
    assert.equal(scene.viewer.hasUnsavedChanges, true)
  })

  test('寫入檔案期間復原，存檔完成後仍然提醒', () => {
    const scene = new TestScene()
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    const { version } = scene.viewer
    scene.viewer.undo()
    scene.viewer.markSaved(version)
    assert.equal(scene.viewer.hasUnsavedChanges, true)
  })
})

describe('GLB 的還原與資源', () => {
  test('刪除後復原，恢復同一個物件，位置、幾何和貼圖都在', () => {
    const scene = new TestScene()
    const { asset, isDisposed } = createTestAsset()
    const tree = scene.addGlb(asset)
    scene.viewer.moveSelectionTo([1, 2, 3])
    const { content } = scene
    const parts = () => {
      const meshes: unknown[] = []
      tree.traverse((child) => {
        if (!(child instanceof Mesh)) return
        const material = child.material as MeshStandardMaterial
        meshes.push(child.geometry, material.map, material.map?.image)
      })
      return meshes
    }
    const before = parts()
    assert.equal(before.length, 3)

    scene.viewer.deleteObject(tree.id)
    assert.equal(scene.glbObjects.length, 0)
    assert.ok(isDisposed(0), '還能復原時不能釋放資源')

    scene.viewer.undo()
    assertSame(scene.glbObjects[0], tree)
    assert.equal(scene.content, content)
    assert.ok(parts().every((part, index) => part === before[index]))
    assert.ok(isDisposed(0))
  })

  test('反覆刪除、復原、重做，不會釋放也不會多出物件', () => {
    const scene = new TestScene()
    const { asset, isDisposed } = createTestAsset()
    const tree = scene.addGlb(asset)
    for (let i = 0; i < 50; i++) {
      scene.viewer.deleteObject(tree.id)
      scene.viewer.undo()
      scene.viewer.redo()
      scene.viewer.undo()
    }
    assert.equal(scene.glbObjects.length, 1)
    assert.deepEqual(scene.stepCount, { undo: 1, redo: 1 })
    assert.ok(isDisposed(0))
  })

  for (const [name, replace] of [
    ['載入新的 IFC', (scene: TestScene) => scene.replaceIfc()],
    ['開啟專案', ({ viewer }: TestScene) => viewer.restoreScene(viewer.takeSnapshot(), createTestIfcModel())],
    ['關閉檢視器', (scene: TestScene) => scene.close()],
  ] as const) {
    test(`${name} 時，釋放已經刪除的物件，而且只釋放一次`, () => {
      const scene = new TestScene()
      const { asset, isDisposed } = createTestAsset()
      scene.viewer.deleteObject(scene.addGlb(asset).id)
      assert.ok(isDisposed(0))
      replace(scene)
      assert.ok(isDisposed(1))
    })
  }

  test('復原加入後做新的編輯，釋放不能再重做的物件', () => {
    const scene = new TestScene()
    const { asset, isDisposed } = createTestAsset()
    scene.addGlb(asset)
    scene.viewer.undo()
    assert.ok(isDisposed(0), '還能重做時不能釋放資源')
    scene.select(scene.elements[0])
    scene.viewer.moveSelectionTo([1, 0, 0])
    assert.ok(isDisposed(1))
  })

  test('反覆加入和刪除不同的模型，只保留最近刪除的幾個', () => {
    const scene = new TestScene()
    const assets = Array.from({ length: 200 }, (_, i) => createTestAsset(`${i}.glb`))
    for (const { asset } of assets) scene.viewer.deleteObject(scene.addGlb(asset).id)
    const kept = assets.filter(({ isDisposed }) => isDisposed(0))
    assert.equal(scene.viewer['getGlbAssets']().length, kept.length)
    assert.equal(kept.length, 10)
    assert.ok(assets.slice(0, -10).every(({ isDisposed }) => isDisposed(1)), '其他的剛好釋放一次')
    while (scene.history.canUndo) scene.viewer.undo()
    scene.replaceIfc()
    assert.ok(assets.every(({ isDisposed }) => isDisposed(1)))
  })

  test('捨棄的步驟裡的物件，後面的步驟還要用時不會釋放', () => {
    const scene = new TestScene()
    const { asset, isDisposed } = createTestAsset()
    const tree = scene.addGlb(asset)
    for (let i = 0; i < 150; i++) scene.viewer.moveSelectionTo([i + 1, 0, 0])
    scene.viewer.deleteObject(tree.id)
    const { content } = scene
    assert.ok(isDisposed(0))
    while (scene.history.canUndo) scene.viewer.undo()
    assertSame(scene.glbObjects[0], tree)
    while (scene.history.canRedo) scene.viewer.redo()
    assert.equal(scene.content, content)
    assert.ok(isDisposed(0))
  })

  test('刪除後復原，存檔的順序不變', () => {
    const scene = new TestScene()
    const { asset } = createTestAsset()
    const [first] = [1, 2, 3].map(() => scene.addGlb(asset))
    const { glbObjects } = scene.viewer.takeSnapshot()
    const listed = scene.objects.map(({ id }) => id)
    scene.viewer.deleteObject(first.id)
    scene.viewer.undo()
    assert.deepEqual(scene.objects.map(({ id }) => id), listed)
    assert.deepEqual(
      scene.viewer.takeSnapshot().glbObjects.map(({ position }) => position),
      glbObjects.map(({ position }) => position),
    )
  })

  test('同一個模型還有其他物件在使用時，不會釋放', () => {
    const scene = new TestScene()
    const { asset, isDisposed } = createTestAsset()
    const first = scene.addGlb(asset)
    const second = scene.addGlb(asset)
    scene.viewer.deleteObject(first.id)
    scene.replaceIfc()
    assert.equal(scene.glbObjects.length, 1)
    assertSame(scene.glbObjects[0], second)
    assert.ok(isDisposed(0))
    scene.viewer.deleteObject(second.id)
    scene.replaceIfc()
    assert.ok(isDisposed(1))
  })

  test('刪除後再加入相同的檔案，共用還沒釋放的模型', () => {
    const scene = new TestScene()
    const { asset, isDisposed } = createTestAsset()
    scene.viewer.deleteObject(scene.addGlb(asset).id)
    const sameFiles: GlbAsset['files'] = asset.files.map(({ name, data }) => ({
      name,
      data: data.slice(0),
    }))
    assertSame(scene.viewer.findGlbAsset(sameFiles), asset)
    scene.addGlb(asset)
    scene.viewer.undo()
    scene.viewer.undo()
    assert.equal(scene.glbObjects.length, 1)
    assert.ok(isDisposed(0))
  })

  test('選取用的高亮材質都會釋放', () => {
    const scene = new TestScene()
    const { asset } = createTestAsset()
    const tree = scene.addGlb(asset)
    const mesh = tree.getObjectByProperty('isMesh', true) as Mesh
    let active = 0
    const seen = new Set<unknown>()
    const track = () => {
      const { material } = mesh
      if (Array.isArray(material) || seen.has(material)) return
      seen.add(material)
      // 選取中的物件用的是複製出來的材質。
      if (scene.selection !== tree) return
      active++
      material.addEventListener('dispose', () => active--)
    }
    track()
    for (let i = 0; i < 10; i++) {
      scene.viewer.deleteObject(tree.id)
      track()
      scene.viewer.undo()
      track()
    }
    assert.ok(seen.size > 10)
    assert.equal(active, 1, '只有目前選取的物件還在使用高亮材質')
    scene.select(scene.elements[0])
    assert.equal(active, 0)
  })
})

describe('快捷鍵', () => {
  const press = (init: Partial<KeyboardEvent>) =>
    ({ ctrlKey: false, metaKey: false, altKey: false, key: '', code: '', ...init }) as KeyboardEvent

  test('Ctrl 和 Cmd 都可以，Z 是復原，Y 是重做', () => {
    for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
      for (const letter of ['z', 'y']) {
        assert.ok(isCtrlShortcut(press({ ...modifier, key: letter }), letter))
        assert.ok(isCtrlShortcut(press({ ...modifier, key: letter.toUpperCase() }), letter))
      }
      assert.equal(isCtrlShortcut(press({ ...modifier, key: 'y' }), 'z'), false)
    }
  })

  test('使用注音輸入法時依實體按鍵判斷', () => {
    assert.ok(isCtrlShortcut(press({ metaKey: true, key: 'ㄈ', code: 'KeyZ' }), 'z'))
    assert.ok(isCtrlShortcut(press({ ctrlKey: true, key: 'ㄗ', code: 'KeyY' }), 'y'))
  })

  test('沒有按 Ctrl 或 Cmd，或同時按了 Alt，都不算', () => {
    assert.equal(isCtrlShortcut(press({ key: 'z' }), 'z'), false)
    assert.equal(isCtrlShortcut(press({ ctrlKey: true, altKey: true, key: 'z' }), 'z'), false)
  })
})
