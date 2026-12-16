import { NumberField } from './NumberField'
import type { NumberRange } from './parseNumber'
import type { Vector3Tuple } from './viewer/sceneSnapshot'

const AXES = ['X', 'Y', 'Z'] as const

interface AxisFieldsProps {
  label: string
  unit: string
  /** IFC 座標系，Z 軸朝上。 */
  values: Vector3Tuple
  digits: number
  range: NumberRange
  onChange: (values: Vector3Tuple) => void
}

/** 三個軸的數值，可以直接輸入。 */
export function AxisFields({ label, unit, values, digits, range, onChange }: AxisFieldsProps) {
  return (
    <div className="axis-fields" role="group" aria-label={`${label}，單位${unit}`}>
      <span>{label}</span>
      {AXES.map((axis, index) => (
        <label key={axis} className={`axis-field axis-${axis.toLowerCase()}`}>
          {axis}
          <NumberField
            value={values[index]}
            digits={digits}
            range={range}
            onCommit={(value) =>
              onChange(values.map((old, i) => (i === index ? value : old)) as Vector3Tuple)
            }
          />
        </label>
      ))}
      <span>{unit}</span>
    </div>
  )
}
