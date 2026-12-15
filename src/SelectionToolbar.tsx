import type { TransformMode } from './viewer/ObjectEditor'
import type { SceneObjectInfo } from './viewer/sceneObject'

const MODES: { mode: TransformMode; label: string }[] = [
  { mode: 'translate', label: '移動' },
  { mode: 'rotate', label: '旋轉' },
  { mode: 'scale', label: '縮放' },
]

interface SelectionToolbarProps {
  selection: SceneObjectInfo
  mode: TransformMode
  onModeChange: (mode: TransformMode) => void
  onDelete: () => void
}

export function SelectionToolbar({
  selection,
  mode,
  onModeChange,
  onDelete,
}: SelectionToolbarProps) {
  return (
    <div className="selection-toolbar">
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
  )
}
