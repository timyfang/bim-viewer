import { Euler, MathUtils, Quaternion } from 'three'
import type { QuaternionTuple, Vector3Tuple } from './sceneSnapshot'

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

/** 交換 Y 和 Z 的倍率。兩個方向的換算方式相同。 */
export function swapScaleAxes([x, y, z]: Vector3Tuple): Vector3Tuple {
  return [x, z, y]
}

/**
 * 把旋轉換算成繞 X、Y、Z 軸的角度，單位是度，依照 X、Y、Z 的順序旋轉。
 * 同一個方向有兩種寫法，取角度較小的，例如繞 Y 轉 100 度不會顯示成 180、80、180。
 */
export function toIfcAngles([x, y, z, w]: QuaternionTuple): Vector3Tuple {
  const euler = new Euler().setFromQuaternion(new Quaternion(...toIfcAxes([x, y, z]), w), 'ZYX')
  const angles: Vector3Tuple = [euler.x, euler.y, euler.z].map(MathUtils.radToDeg) as Vector3Tuple
  const other: Vector3Tuple = [turnHalf(angles[0]), turnHalf(-angles[1]), turnHalf(angles[2])]
  return getTotal(other) < getTotal(angles) ? other : angles
}

export function fromIfcAngles(angles: Vector3Tuple): QuaternionTuple {
  const [x, y, z] = angles.map(MathUtils.degToRad)
  const quaternion = new Quaternion().setFromEuler(new Euler(x, y, z, 'ZYX'))
  return [...fromIfcAxes([quaternion.x, quaternion.y, quaternion.z]), quaternion.w]
}

/** 加上半圈，維持在正負 180 度之間。 */
const turnHalf = (angle: number) => (angle > 0 ? angle - 180 : angle + 180)

const getTotal = (angles: Vector3Tuple) =>
  angles.reduce((total, angle) => total + Math.abs(angle), 0)
