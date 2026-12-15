export interface LoadingState {
  fileName: string
  label: string
  /** 0 到 1，無法估計進度時是 null。 */
  ratio: number | null
}

export function LoadingPanel({ fileName, label, ratio }: LoadingState) {
  const percent = ratio === null ? null : Math.floor(ratio * 100)
  return (
    <div className="loading-panel" role="status">
      <p className="loading-file">{fileName}</p>
      {/* 沒有 value 時，瀏覽器會顯示來回移動的進度條。 */}
      <progress max={100} value={percent ?? undefined} aria-label="載入進度" />
      <p>
        {label}
        {percent !== null && ` ${percent}%`}
      </p>
    </div>
  )
}
