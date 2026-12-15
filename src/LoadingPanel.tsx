import type { IfcProgress } from './ifc/types'

const STAGE_LABELS: Record<IfcProgress['stage'], string> = {
  read: '讀取檔案',
  parse: '解析 IFC',
  geometry: '產生 3D 幾何',
}

interface LoadingPanelProps {
  fileName: string
  progress: IfcProgress
}

export function LoadingPanel({ fileName, progress: { stage, ratio } }: LoadingPanelProps) {
  const percent = ratio === null ? null : Math.floor(ratio * 100)
  return (
    <div className="loading-panel" role="status">
      <p className="loading-file">{fileName}</p>
      {/* 沒有 value 時，瀏覽器會顯示來回移動的進度條。 */}
      <progress max={100} value={percent ?? undefined} aria-label="載入進度" />
      <p>
        {STAGE_LABELS[stage]}
        {percent !== null && ` ${percent}%`}
      </p>
    </div>
  )
}
