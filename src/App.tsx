import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { createIfcModel } from './ifc/ifcModel'
import { loadIfc } from './ifc/loadIfc'
import type { IfcProgress } from './ifc/types'
import { LoadingPanel, type LoadingState } from './LoadingPanel'
import { SelectionToolbar } from './SelectionToolbar'
import type { TransformMode } from './viewer/ObjectEditor'
import type { SceneObjectInfo } from './viewer/sceneObject'
import type { Viewer } from './viewer/Viewer'
import { Viewport } from './viewer/Viewport'

const IFC_STAGE_LABELS: Record<IfcProgress['stage'], string> = {
  read: '讀取檔案',
  parse: '解析 IFC',
  geometry: '產生 3D 幾何',
}

export function App() {
  const viewerRef = useRef<Viewer>(null)
  const ifcInputRef = useRef<HTMLInputElement>(null)
  const glbInputRef = useRef<HTMLInputElement>(null)
  const [model, setModel] = useState<{ fileName: string; elementCount: number } | null>(null)
  const [loading, setLoading] = useState<LoadingState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [selection, setSelection] = useState<SceneObjectInfo | null>(null)
  const [mode, setMode] = useState<TransformMode>('translate')

  async function openFiles(files: File[]) {
    const viewer = viewerRef.current
    if (!viewer || loading || files.length === 0) return

    const ifcFiles = files.filter((file) => /\.ifc$/i.test(file.name))
    const glbFiles = files.filter((file) => /\.(glb|gltf)$/i.test(file.name))
    if (ifcFiles.length > 1) {
      setError('一次只能載入一個 IFC 檔案。')
      return
    }
    if (ifcFiles.length === 0 && glbFiles.length === 0) {
      const names = files.map((file) => `「${file.name}」`).join('、')
      setError(`無法載入${names}。請選擇 .ifc、.glb 或 .gltf 檔案。`)
      return
    }

    setError(null)
    const errors: string[] = []
    const attempt = async (file: File, load: () => Promise<void>) => {
      try {
        await load()
      } catch (reason) {
        const message = reason instanceof Error ? reason.message : String(reason)
        errors.push(`無法載入「${file.name}」：${message}`)
      }
    }
    for (const file of ifcFiles) await attempt(file, () => openIfc(viewer, file))
    for (const file of glbFiles) await attempt(file, () => addGlb(viewer, file, files))
    setLoading(null)
    if (errors.length > 0) setError(errors.join('\n'))
  }

  async function openIfc(viewer: Viewer, file: File) {
    const showProgress = ({ stage, ratio }: IfcProgress) =>
      setLoading({ fileName: file.name, label: IFC_STAGE_LABELS[stage], ratio })
    showProgress({ stage: 'read', ratio: null })
    const elements = await loadIfc(file, showProgress)
    // 到這一步才動到場景，載入失敗時原本的模型不受影響。
    viewer.setIfcModel(createIfcModel(elements))
    setModel({ fileName: file.name, elementCount: elements.length })
  }

  async function addGlb(viewer: Viewer, file: File, companions: File[]) {
    setLoading({ fileName: file.name, label: '載入 3D 模型', ratio: null })
    // glTF 的程式不小，第一次用到時才下載。
    const { readGlbSource, parseGlb } = await import('./glb/loadGlb')
    const source = await readGlbSource(file, companions)
    viewer.addGlb(viewer.findGlbAsset(source) ?? (await parseGlb(source)))
  }

  function handleModeChange(nextMode: TransformMode) {
    setMode(nextMode)
    viewerRef.current?.setTransformMode(nextMode)
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    void openFiles([...(event.target.files ?? [])])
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
    void openFiles([...event.dataTransfer.files])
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
        <button type="button" disabled={!!loading} onClick={() => ifcInputRef.current?.click()}>
          開啟 IFC
        </button>
        <button type="button" disabled={!!loading} onClick={() => glbInputRef.current?.click()}>
          加入 GLB
        </button>
        <input ref={ifcInputRef} type="file" accept=".ifc" hidden onChange={handleInputChange} />
        <input
          ref={glbInputRef}
          type="file"
          accept=".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp"
          multiple
          hidden
          onChange={handleInputChange}
        />
        {model && (
          <p className="model-info">
            {model.fileName}，{model.elementCount} 個構件
          </p>
        )}
      </header>
      <main className="app-main">
        <Viewport viewerRef={viewerRef} onSelectionChange={setSelection} />
        {!model && !selection && !loading && !dragging && (
          <p className="empty-hint">把 .ifc 檔案拖放到這裡，或按「開啟 IFC」選擇檔案</p>
        )}
        {model && !selection && !loading && (
          <p className="empty-hint">點選物件，就能移動、旋轉或縮放</p>
        )}
        {selection && (
          <SelectionToolbar
            selection={selection}
            mode={mode}
            onModeChange={handleModeChange}
            onDelete={() => viewerRef.current?.deleteSelection()}
          />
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
        {dragging && !loading && <div className="drop-overlay">放開以載入 IFC 或 GLB</div>}
      </main>
    </div>
  )
}
