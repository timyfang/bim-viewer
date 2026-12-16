import type { Vector3Tuple } from './sceneSnapshot'

/** 公尺。大地座標通常是幾百萬，超過這個範圍應該是打錯了。 */
const MAX_COORDINATE = 10_000_000

/**
 * 介面使用 IFC 的座標系，Z 軸朝上，X 和 Y 是水平方向。
 * three.js 是 Y 軸朝上，IFC 的 Y 對應到 three.js 的負 Z。
 */
export function toIfcAxes([x, y, z]: Vector3Tuple): Vector3Tuple {
  return [x, -z, y]
}

export function fromIfcAxes([x, y, z]: Vector3Tuple): Vector3Tuple {
  return [x, z, -y]
}

/** 讀取使用者輸入的座標。不是數字或超出範圍時回傳 null。中文輸入法的全形數字也可以使用。 */
export function parseCoordinate(text: string): number | null {
  const normalized = text.normalize('NFKC').trim()
  const value = Number(normalized)
  return normalized !== '' && Math.abs(value) <= MAX_COORDINATE ? value : null
}
