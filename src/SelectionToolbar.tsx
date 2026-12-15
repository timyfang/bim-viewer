import type { IfcElementInfo } from './ifc/ifcModel'
import type { TransformMode } from './viewer/ObjectEditor'

const MODES: { mode: TransformMode; label: string }[] = [
  { mode: 'translate', label: '移動' },
  { mode: 'rotate', label: '旋轉' },
  { mode: 'scale', label: '縮放' },
]

interface SelectionToolbarProps {
  selection: IfcElementInfo
  mode: TransformMode
  onModeChange: (mode: TransformMode) => void
}

export function SelectionToolbar({ selection, mode, onModeChange }: SelectionToolbarProps) {
  return (
    <div className="selection-toolbar">
      <div className="selection-info">
        <p className="selection-name">{selection.name}</p>
        <p className="selection-type">{selection.type}</p>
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
    </div>
  )
}
