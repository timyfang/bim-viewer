import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { parseNumber, type NumberRange } from './parseNumber'
import { isCtrlShortcut } from './useCtrlShortcut'

interface NumberFieldProps {
  /** 外面沒有 label 時，說明這個欄位的用途。 */
  label?: string
  value: number
  /** 顯示到小數點後幾位。 */
  digits: number
  /** 超出範圍的輸入不會套用。 */
  range: NumberRange
  onCommit: (value: number) => void
}

/** 按 Enter 或離開欄位時套用。按 Esc 放棄輸入，再按一次離開欄位。 */
export function NumberField({ label, value, digits, range, onCommit }: NumberFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  /** 正在輸入、還沒有套用的文字。 */
  const [draft, setDraft] = useState<string | null>(null)
  const text = formatNumber(value, digits)

  // 按下控制桿時，拖曳會比欄位失去焦點更早開始，所以先結束輸入，數值才不會遺失。
  useEffect(() => {
    const finishInput = ({ target }: PointerEvent) => {
      if (target !== inputRef.current) inputRef.current?.blur()
    }
    window.addEventListener('pointerdown', finishInput, true)
    return () => window.removeEventListener('pointerdown', finishInput, true)
  }, [])

  function commit() {
    setDraft(null)
    // 畫面上只顯示到固定的位數，沒有改過就不套用，否則會捨去後面的位數。
    if (draft === null || draft === text) return
    const number = parseNumber(draft, range)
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
    <input
      ref={inputRef}
      className="number-field"
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      value={draft ?? text}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.target.select()}
      onBlur={commit}
      onKeyDown={handleKeyDown}
    />
  )
}

function formatNumber(value: number, digits: number): string {
  const unit = 10 ** digits
  // 加 0 是為了把負零變成零，否則會顯示 -0.000。
  return (Math.round(value * unit) / unit + 0).toFixed(digits)
}
