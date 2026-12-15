interface ScaleSliderProps {
  /** 目前是原始大小的幾倍。 */
  scale: number
  /** 拖動過程中會連續觸發。 */
  onChange: (scale: number) => void
  onFinish: () => void
}

/**
 * 等比例縮放的拉桿，範圍是 0.1 到 10 倍。
 * 使用對數刻度，中間剛好是原始大小，放大和縮小的手感也相同。
 */
export function ScaleSlider({ scale, onChange, onFinish }: ScaleSliderProps) {
  const percent = `${Math.round(scale * 100)}%`
  return (
    <label className="scale-slider">
      大小
      <input
        type="range"
        min={-1}
        max={1}
        step={0.01}
        // 要轉成數字，不能留下尾數的零。瀏覽器會把 0.20 改成 0.2，React 以為值變了，
        // 放開後會再觸發一次 onChange，變成又開始縮放。
        value={Number(Math.log10(scale).toFixed(2))}
        aria-valuetext={percent}
        onChange={(event) => onChange(10 ** event.target.valueAsNumber)}
        onPointerUp={onFinish}
        onKeyUp={onFinish}
        onBlur={onFinish}
      />
      <span className="scale-value">{percent}</span>
    </label>
  )
}
