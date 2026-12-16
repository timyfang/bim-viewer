import { useRef } from 'react'
import { NumberField } from './NumberField'
import type { NumberRange } from './parseNumber'

interface ScaleSliderProps {
  /** 目前是原始大小的幾倍。三個方向不同時是平均值，調整時維持原本的比例。 */
  scale: number
  isUniform: boolean
  percentRange: NumberRange
  /** 拖動過程中會連續觸發。 */
  onChange: (scale: number) => void
  onFinish: () => void
}

/**
 * 等比例縮放的拉桿，範圍是 0.1 到 10 倍。
 * 使用對數刻度，中間剛好是原始大小，放大和縮小的手感也相同。需要準確的大小時，在右邊輸入百分比。
 */
export function ScaleSlider({
  scale,
  isUniform,
  percentRange,
  onChange,
  onFinish,
}: ScaleSliderProps) {
  /** 正在用滑鼠或觸控拖動，不是用鍵盤調整。 */
  const draggingRef = useRef(false)
  const label = isUniform ? '大小' : '平均大小'

  function finish() {
    draggingRef.current = false
    onFinish()
  }

  return (
    <div className="scale-slider">
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        min={-1}
        max={1}
        step={0.01}
        // 要轉成數字，不能留下尾數的零。瀏覽器會把 0.20 改成 0.2，React 以為值變了，
        // 放開後會再觸發一次 onChange，變成又開始縮放。
        value={Number(Math.log10(scale).toFixed(2))}
        aria-valuetext={`${Math.round(scale * 100)}%`}
        onChange={(event) => onChange(10 ** event.target.valueAsNumber)}
        onPointerDown={() => {
          draggingRef.current = true
        }}
        onPointerUp={finish}
        onPointerCancel={finish}
        // 開啟右鍵選單後，可能收不到放開的事件。
        onContextMenu={finish}
        // 拖動途中按到其他按鍵，不能算是放開拉桿。
        onKeyUp={() => {
          if (!draggingRef.current) onFinish()
        }}
        onBlur={finish}
      />
      <NumberField
        label={`${label}，單位%`}
        value={scale * 100}
        digits={1}
        range={percentRange}
        onCommit={(percent) => {
          onChange(percent / 100)
          onFinish()
        }}
      />
      <span>%</span>
    </div>
  )
}
