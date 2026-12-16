import { AxisFields } from './AxisFields'
import type { NumberRange } from './parseNumber'
import { ScaleSlider } from './ScaleSlider'
import type { TransformMode } from './viewer/ObjectEditor'
import type { SceneObjectInfo } from './viewer/sceneObject'
import type { Vector3Tuple } from './viewer/sceneSnapshot'
import type { SelectionTransform } from './viewer/Viewer'

const MODES: { mode: TransformMode; label: string }[] = [
  { mode: 'translate', label: '移動' },
  { mode: 'rotate', label: '旋轉' },
  { mode: 'scale', label: '縮放' },
]

/** 公尺。大地座標通常是幾百萬，超過這個範圍應該是打錯了。 */
const POSITION_RANGE: NumberRange = [-10_000_000, 10_000_000]
const ANGLE_RANGE: NumberRange = [-360, 360]
/** 和控制桿的範圍相同，0.01 到 100 倍。 */
const PERCENT_RANGE: NumberRange = [1, 10_000]

interface SelectionToolbarProps {
  selection: SceneObjectInfo
  mode: TransformMode
  transform: SelectionTransform
  onModeChange: (mode: TransformMode) => void
  onPositionChange: (position: Vector3Tuple) => void
  onRotationChange: (angles: Vector3Tuple) => void
  onAxisScaleChange: (scale: Vector3Tuple) => void
  onScaleChange: (scale: number) => void
  onScaleFinish: () => void
  onDelete: () => void
}

export function SelectionToolbar({
  selection,
  mode,
  transform,
  onModeChange,
  onPositionChange,
  onRotationChange,
  onAxisScaleChange,
  onScaleChange,
  onScaleFinish,
  onDelete,
}: SelectionToolbarProps) {
  return (
    <div className="selection-toolbar">
      {mode === 'translate' && (
        <AxisFields
          label={selection.kind === 'ifc' ? '中心座標' : '底部中心座標'}
          unit="公尺"
          values={transform.position}
          digits={3}
          range={POSITION_RANGE}
          onChange={onPositionChange}
        />
      )}
      {mode === 'rotate' && (
        <AxisFields
          label="旋轉角度"
          unit="度"
          values={transform.rotation}
          digits={1}
          range={ANGLE_RANGE}
          onChange={onRotationChange}
        />
      )}
      {mode === 'scale' && (
        <>
          <ScaleSlider
            scale={transform.averageScale}
            isUniform={Math.max(...transform.scale) - Math.min(...transform.scale) < 1e-6}
            percentRange={PERCENT_RANGE}
            onChange={onScaleChange}
            onFinish={onScaleFinish}
          />
          <AxisFields
            label="各方向大小"
            unit="%"
            values={transform.scale.map((value) => value * 100) as Vector3Tuple}
            digits={1}
            range={PERCENT_RANGE}
            onChange={(percents) =>
              onAxisScaleChange(percents.map((value) => value / 100) as Vector3Tuple)
            }
          />
        </>
      )}
      <div className="toolbar-row">
        <div className="selection-info">
          <p className="selection-name">{selection.name}</p>
          <p className="selection-type">{selection.kind === 'ifc' ? selection.type : 'GLB 物件'}</p>
        </div>
        <div className="mode-buttons" role="group" aria-label="操作方式">
          {MODES.map((item) => (
            <button
              key={item.mode}
              type="button"
              aria-pressed={item.mode === mode}
              onClick={() => onModeChange(item.mode)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {selection.kind === 'glb' && (
          <button type="button" className="delete-button" onClick={onDelete}>
            刪除
          </button>
        )}
      </div>
    </div>
  )
}
