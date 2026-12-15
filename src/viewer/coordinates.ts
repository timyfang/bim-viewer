import type { Vector3Tuple } from './sceneSnapshot'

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
