import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { createIfcModel, type IfcElementInfo } from './ifc/ifcModel'
import { loadIfc } from './ifc/loadIfc'
import type { IfcProgress } from './ifc/types'
import { LoadingPanel } from './LoadingPanel'
import { SelectionToolbar } from './SelectionToolbar'
import type { TransformMode } from './viewer/ObjectEditor'
import type { Viewer } from './viewer/Viewer'
import { Viewport } from './viewer/Viewport'

export function App() {
  const viewerRef = useRef<Viewer>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [model, setModel] = useState<{ fileName: string; elementCount: number } | null>(null)
  const [loading, setLoading] = useState<{ fileName: string; progress: IfcProgress } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [selection, setSelection] = useState<IfcElementInfo | null>(null)
  const [mode, setMode] = useState<TransformMode>('translate')

  async function openFiles(files: FileList | null) {
    if (!viewerRef.current || loading || !files || files.length === 0) return
    if (files.length > 1) {
      setError('一次只能載入一個 IFC 檔案。')
      return
    }
    const file = files[0]
    if (!file.name.toLowerCase().endsWith('.ifc')) {
      setError(`「${file.name}」不是 .ifc 檔案。`)
      return
    }

    setError(null)
    setLoading({ fileName: file.name, progress: { stage: 'read', ratio: null } })
    try {
      const elements = await loadIfc(file, (progress) =>
        setLoading({ fileName: file.name, progress }),
      )
      // 到這一步才動到場景，載入失敗時原本的模型不受影響。
      viewerRef.current?.setIfcModel(createIfcModel(elements))
      setModel({ fileName: file.name, elementCount: elements.length })
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason)
      setError(`無法載入「${file.name}」：${message}`)
    } finally {
      setLoading(null)
    }
  }

  function handleModeChange(nextMode: TransformMode) {
    setMode(nextMode)
    viewerRef.current?.setTransformMode(nextMode)
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    void openFiles(event.target.files)
    // 清空後，重複選同一個檔案也會觸發 change。
    event.target.value = ''
  }

  function handleDragOver(event: DragEvent) {
    // 沒有 preventDefault 的話，瀏覽器會直接開啟拖進來的檔案。
    event.preventDefault()
    if (event.dataTransfer.types.includes('Files')) setDragging(true)
  }

  function handleDragLeave(event: DragEvent) {
    // 移到子元素上也會觸發 dragleave，真的離開頁面時才取消提示。
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    void openFiles(event.dataTransfer.files)
  }

  return (
    <div
      className="app"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="app-header">
        <h1>BIM 3D 檢視器</h1>
        <button type="button" disabled={!!loading} onClick={() => fileInputRef.current?.click()}>
          開啟 IFC
        </button>
        <input ref={fileInputRef} type="file" accept=".ifc" hidden onChange={handleInputChange} />
        {model && (
          <p className="model-info">
            {model.fileName}，{model.elementCount} 個構件
          </p>
        )}
      </header>
      <main className="app-main">
        <Viewport viewerRef={viewerRef} onSelectionChange={setSelection} />
        {!model && !loading && !dragging && (
          <p className="empty-hint">把 .ifc 檔案拖放到這裡，或按「開啟 IFC」選擇檔案</p>
        )}
        {model && !selection && !loading && (
          <p className="empty-hint">點選構件，就能移動、旋轉或縮放</p>
        )}
        {selection && (
          <SelectionToolbar selection={selection} mode={mode} onModeChange={handleModeChange} />
        )}
        {error && (
          <div className="error-banner" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setError(null)}>
              關閉
            </button>
          </div>
        )}
        {loading && <LoadingPanel {...loading} />}
        {dragging && !loading && <div className="drop-overlay">放開以載入 IFC</div>}
      </main>
    </div>
  )
}
