import * as assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { MathUtils, Quaternion, Vector3 } from 'three'
import { parseNumber } from '../src/parseNumber'
import { fromIfcAngles, fromIfcAxes, toIfcAngles } from '../src/viewer/coordinates'
import type { Vector3Tuple } from '../src/viewer/sceneSnapshot'

describe('數字欄位', () => {
  const parseCoordinate = (text: string) => parseNumber(text, [-10_000_000, 10_000_000])

  test('接受一般的數字、全形數字和大地座標', () => {
    assert.equal(parseCoordinate(' -3.5 '), -3.5)
    assert.equal(parseCoordinate('１２．５'), 12.5)
    assert.equal(parseCoordinate('2655000.123'), 2655000.123)
    assert.equal(parseCoordinate('-10000000'), -10000000)
  })

  test('不是數字或太大時不套用', () => {
    for (const text of ['', '  ', 'abc', 'NaN', 'Infinity', '1e308', '-1e200', '10000001']) {
      assert.equal(parseCoordinate(text), null, text)
    }
  })
})

describe('旋轉角度', () => {
  const rotate = (angles: Vector3Tuple) => new Quaternion(...fromIfcAngles(angles))
  const round = (angles: Vector3Tuple) => angles.map((angle) => Math.round(angle * 1e6) / 1e6 + 0)

  test('繞 IFC 的軸旋轉，方向符合右手定則', () => {
    // 繞 Z 轉 90 度，X 方向會變成 Y 方向。
    for (const [angles, from, to] of [
      [[0, 0, 90], [1, 0, 0], [0, 1, 0]],
      [[90, 0, 0], [0, 1, 0], [0, 0, 1]],
      [[0, 90, 0], [0, 0, 1], [1, 0, 0]],
    ] as Vector3Tuple[][]) {
      const turned = new Vector3(...fromIfcAxes(from)).applyQuaternion(rotate(angles))
      assert.ok(turned.distanceTo(new Vector3(...fromIfcAxes(to))) < 1e-9, String(angles))
    }
  })

  test('只繞一個軸旋轉時，顯示的就是輸入的角度', () => {
    for (let axis = 0; axis < 3; axis++) {
      for (const angle of [-179, -100, -90, -45.5, 0, 30, 89.9, 90, 90.1, 120, 180]) {
        const angles: Vector3Tuple = [0, 0, 0]
        angles[axis] = angle
        const shown = round(toIfcAngles(fromIfcAngles(angles)))
        // 180 度和 -180 度是同一個方向。
        assert.deepEqual(shown.map((value) => (value === -180 ? 180 : value)), angles)
      }
    }
  })

  test('任何角度換算後再換算回來，方向都不變', () => {
    for (let x = -180; x <= 180; x += 45) {
      for (let y = -180; y <= 180; y += 15) {
        for (let z = -180; z <= 180; z += 45) {
          const before = rotate([x, y, z])
          const after = rotate(toIfcAngles(before.toArray()))
          assert.ok(MathUtils.radToDeg(before.angleTo(after)) < 0.05, `${x}, ${y}, ${z}`)
        }
      }
    }
  })
})
