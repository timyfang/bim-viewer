import * as assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { parseCoordinate } from '../src/viewer/coordinates'

describe('座標欄位', () => {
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
