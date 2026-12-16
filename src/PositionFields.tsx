import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { isCtrlShortcut } from './useCtrlShortcut'
import type { Vector3Tuple } from './viewer/sceneSnapshot'

const AXES = ['X', 'Y', 'Z'] as const

interface PositionFieldsProps {
  /** 說明這是物件哪一點的座標。 */
  label: string
  /** IFC 座標系，單位是公尺，Z 是高度。 */
  position: Vector3Tuple
  onChange: (position: Vector3Tuple) => void
}

export function PositionFields({ label, position, onChange }: PositionFieldsProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  // 按下控制桿時，拖曳會比欄位失去焦點更早開始，所以先結束輸入，數值才不會遺失。
  useEffect(() => {
    const finishInput = ({ target }: PointerEvent) => {
      const { activeElement } = document
      if (activeElement === target || !containerRef.current?.contains(activeElement)) return
      ;(activeElement as HTMLElement).blur()
    }
    window.addEventListener('pointerdown', finishInput, true)
    return () => window.removeEventListener('pointerdown', finishInput, true)
  }, [])

  return (
    <div ref={containerRef} className="position-fields" role="group" aria-label={`${label}，單位公尺`}>
      <span>{label}</span>
      {AXES.map((axis, index) => (
        <AxisField
          key={axis}
          axis={axis}
          value={position[index]}
          onCommit={(value) =>
            onChange(position.map((old, i) => (i === index ? value : old)) as Vector3Tuple)
          }
        />
      ))}
      <span>公尺</span>
    </div>
  )
}

interface AxisFieldProps {
  axis: (typeof AXES)[number]
  value: number
  onCommit: (value: number) => void
}

/** 按 Enter 或離開欄位時套用。按 Esc 放棄輸入，再按一次離開欄位。 */
function AxisField({ axis, value, onCommit }: AxisFieldProps) {
  /** 正在輸入、還沒有套用的文字。 */
  const [draft, setDraft] = useState<string | null>(null)
  const text = formatMeters(value)

  function commit() {
    setDraft(null)
    // 畫面上只顯示到公釐，沒有改過就不套用，否則會捨去後面的位數。
    if (draft === null || draft === text) return
    const number = parseNumber(draft)
    if (number !== null) onCommit(number)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const { key, nativeEvent, currentTarget } = event
    const { isComposing } = nativeEvent
    // 輸入途中的 Ctrl+Z 只復原文字，不影響場景。用輸入法組字時也一樣。
    const isUndoOrRedo = isCtrlShortcut(nativeEvent, 'z') || isCtrlShortcut(nativeEvent, 'y')
    if (isUndoOrRedo && (isComposing || draft !== null)) event.stopPropagation()
    // 組字時，Enter 和 Esc 是給輸入法的。
    if (isComposing) return
    // 存檔前先套用，檔案才會包含剛輸入的數值。
    if (key === 'Enter' || isCtrlShortcut(nativeEvent, 's')) commit()
    else if (key === 'Escape' && draft !== null) setDraft(null)
    else if (key === 'Escape') currentTarget.blur()
  }

  return (
    <label className={`axis-field axis-${axis.toLowerCase()}`}>
      {axis}
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={draft ?? text}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={commit}
        onKeyDown={handleKeyDown}
      />
    </label>
  )
}

function formatMeters(value: number): string {
  // 加 0 是為了把負零變成零，否則會顯示 -0.000。
  return (Math.round(value * 1000) / 1000 + 0).toFixed(3)
}

/** 不是數字時回傳 null。中文輸入法的全形數字也可以使用。 */
function parseNumber(text: string): number | null {
  const normalized = text.normalize('NFKC').trim()
  const value = Number(normalized)
  return normalized !== '' && Number.isFinite(value) ? value : null
}
