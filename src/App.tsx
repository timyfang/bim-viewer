import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { HelpPanel } from './HelpPanel'
import { createIfcModel } from './ifc/ifcModel'
import { loadIfc } from './ifc/loadIfc'
import type { IfcProgress } from './ifc/types'
import { LoadingPanel, type LoadingState } from './LoadingPanel'
import { ObjectPanel } from './ObjectPanel'
import { openProject, packProject, type OpenedScene } from './project/projectFile'
import {
  canPickProject,
  chooseTarget,
  pickProject,
  type PickedProject,
  type ProjectTarget,
} from './project/projectStorage'
import { loadSampleScene } from './sampleScene'
import { SelectionToolbar } from './SelectionToolbar'
import { readSourceFile } from './sourceFile'
import { UnsavedDialog, type UnsavedAnswer } from './UnsavedDialog'
import { useCtrlShortcut } from './useCtrlShortcut'
import { useUnloadWarning } from './useUnloadWarning'
import type { TransformMode } from './viewer/ObjectEditor'
import type { SceneObjectInfo, SceneObjectItem } from './viewer/sceneObject'
import type { HistoryState, SelectionTransform, Viewer } from './viewer/Viewer'
import { Viewport } from './viewer/Viewport'

const IFC_STAGE_LABELS: Record<IfcProgress['stage'], string> = {
  parse: '解析 IFC',
  geometry: '產生 3D 幾何',
}

export function App() {
  const viewerRef = useRef<Viewer>(null)
  const ifcInputRef = useRef<HTMLInputElement>(null)
  const glbInputRef = useRef<HTMLInputElement>(null)
  const projectInputRef = useRef<HTMLInputElement>(null)
  /** 上次儲存或開啟的專案檔。有值時，儲存會直接覆寫它。 */
  const targetRef = useRef<ProjectTarget>(null)
  /** 正在開啟檔案。busy 要等畫面更新才會改變，擋不住同時觸發的第二次。 */
  const openingRef = useRef(false)
  const [model, setModel] = useState<{ fileName: string; elementCount: number } | null>(null)
  const [loading, setLoading] = useState<LoadingState | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [unsaved, setUnsaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [selection, setSelection] = useState<SceneObjectInfo | null>(null)
  const [objects, setObjects] = useState<SceneObjectItem[]>([])
  const [transform, setTransform] = useState<SelectionTransform>({
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    averageScale: 1,
  })
  const [history, setHistory] = useState<HistoryState>({ canUndo: false, canRedo: false })
  const [mode, setMode] = useState<TransformMode>('translate')
  const [question, setQuestion] = useState<{
    message: string
    answer: (answer: UnsavedAnswer) => void
  } | null>(null)
  const busy = saving || !!loading || !!question

  useCtrlShortcut('s', () => void saveProject())
  useCtrlShortcut('z', undo)
  useCtrlShortcut('y', redo)
  // macOS 的軟體多半用 Cmd+Shift+Z 重做。
  useCtrlShortcut('z', redo, true)
  useUnloadWarning(() => viewerRef.current?.hasUnsavedChanges ?? false)

  useEffect(() => {
    if (!savedMessage) return
    const timer = setTimeout(() => setSavedMessage(null), 4000)
    return () => clearTimeout(timer)
  }, [savedMessage])

  /** 一次只能開啟一批檔案，否則後完成的會無聲取代先完成的。 */
  async function openExclusively(open: (viewer: Viewer) => Promise<void>) {
    const viewer = viewerRef.current
    if (!viewer || busy || openingRef.current) return
    openingRef.current = true
    try {
      await open(viewer)
    } finally {
      openingRef.current = false
    }
  }

  async function openFiles(viewer: Viewer, files: File[]) {
    if (files.length === 0) return

    const projectFiles = files.filter((file) => /\.zip$/i.test(file.name))
    const ifcFiles = files.filter((file) => /\.ifc$/i.test(file.name))
    const glbFiles = files.filter((file) => /\.(glb|gltf)$/i.test(file.name))
    if (projectFiles.length > 0) {
      if (files.length > 1) setError('專案檔請單獨開啟，不要和其他檔案一起選取。')
      else {
        const [file] = files
        await loadProject(viewer, { name: file.name, getFile: async () => file, target: null })
      }
      return
    }
    if (ifcFiles.length > 1) {
      setError('一次只能載入一個 IFC 檔案。')
      return
    }
    if (ifcFiles.length === 0 && glbFiles.length === 0) {
      const names = files.map((file) => `「${file.name}」`).join('、')
      setError(`無法載入${names}。請選擇 .ifc、.glb、.gltf，或專案的 .zip 檔案。`)
      return
    }

    // 場景裡還沒有 IFC 時，載入 IFC 不會蓋掉任何東西。
    if (ifcFiles.length > 0 && model) {
      const message = `載入「${ifcFiles[0].name}」會取代目前的 IFC 模型和對構件的變更，GLB 物件會保留。`
      if (!(await confirmReplace(viewer, message))) return
    }

    setError(null)
    viewer.setEditable(false)
    const errors: string[] = []
    const attempt = async (file: File, load: () => Promise<void>) => {
      try {
        await load()
      } catch (reason) {
        errors.push(`無法載入「${file.name}」：${getMessage(reason)}`)
      }
    }
    for (const file of ifcFiles) await attempt(file, () => openIfc(viewer, file))
    for (const file of glbFiles) await attempt(file, () => addGlb(viewer, file, files))
    viewer.setEditable(true)
    setLoading(null)
    if (errors.length > 0) setError(errors.join('\n'))
  }

  async function openIfc(viewer: Viewer, file: File) {
    setLoading({ fileName: file.name, label: '讀取檔案', ratio: null })
    const source = await readSourceFile(file)
    const elements = await loadIfc(source, (progress) => showIfcProgress(file.name, progress))
    // 到這一步才動到場景，載入失敗時原本的模型不受影響。
    viewer.setIfcModel(createIfcModel(elements), source)
    // 換了另一個 IFC，下次儲存要重新選位置，避免蓋掉原本的專案。
    if (model) targetRef.current = null
    setModel({ fileName: file.name, elementCount: elements.length })
  }

  async function addGlb(viewer: Viewer, file: File, companions: File[]) {
    setLoading({ fileName: file.name, label: '載入 3D 模型', ratio: null })
    // glTF 的程式不小，第一次用到時才下載。
    const { readGlbSource, parseGlb } = await import('./glb/loadGlb')
    const source = await readGlbSource(file, companions)
    viewer.addGlb(viewer.findGlbAsset(source) ?? (await parseGlb(source)))
  }

  async function handleOpenProjectClick() {
    if (!canPickProject()) {
      projectInputRef.current?.click()
      return
    }
    try {
      const picked = await pickProject()
      if (picked) await openExclusively((viewer) => loadProject(viewer, picked))
    } catch (reason) {
      console.error(reason)
      setError('無法開啟選取的檔案。')
    }
  }

  /** 有未儲存的變更時先詢問。回傳 false 代表不要繼續。 */
  async function confirmReplace(viewer: Viewer, message: string): Promise<boolean> {
    // 儲存期間仍然可以編輯，存完如果又有新的變更，就再問一次。
    while (viewer.hasUnsavedChanges) {
      const answer = await new Promise<UnsavedAnswer>((resolve) =>
        setQuestion({ message, answer: resolve }),
      )
      setQuestion(null)
      if (answer === 'cancel') return false
      if (answer === 'discard') return true
      if (!(await saveProject())) return false
      if (!targetRef.current?.canConfirmWrite) {
        setError('已開始下載目前的專案。確認檔案存好後，請再開啟一次。')
        return false
      }
    }
    return true
  }

  async function loadProject(viewer: Viewer, { name, getFile, target }: PickedProject) {
    if (!(await confirmReplace(viewer, `開啟「${name}」會取代整個場景。`))) return
    setLoading({ fileName: name, label: '讀取專案', ratio: null })
    await replaceScene(viewer, name, target, async () => {
      const { data } = await readSourceFile(await getFile())
      return openProject(data, (progress) => showIfcProgress(name, progress))
    })
  }

  async function loadSample(viewer: Viewer) {
    // 刪光物件後畫面也是空的，這時可能還有未儲存的變更。
    if (!(await confirmReplace(viewer, '載入範例模型會取代整個場景。'))) return
    const showDownload = (fileName: string, ratio: number) =>
      setLoading({ fileName, label: '下載範例檔案', ratio })
    await replaceScene(viewer, '範例模型', null, () =>
      loadSampleScene(showDownload, showIfcProgress),
    )
  }

  /** 用 load 載入的內容取代整個場景。之後儲存會寫入 target，null 代表要重新選位置。 */
  async function replaceScene(
    viewer: Viewer,
    name: string,
    target: ProjectTarget | null,
    load: () => Promise<OpenedScene>,
  ) {
    setError(null)
    viewer.setEditable(false)
    try {
      const { scene, ifcModel } = await load()
      // 全部解析成功才動到場景，失敗時原本的場景不受影響。
      // 先忘記原本的儲存位置。萬一換到一半出錯，之後儲存才不會蓋掉原本的專案。
      targetRef.current = null
      viewer.restoreScene(scene, ifcModel)
      targetRef.current = target
      setModel(
        scene.ifc &&
          ifcModel && {
            fileName: scene.ifc.source.name,
            elementCount: ifcModel.children.length,
          },
      )
    } catch (reason) {
      setError(`無法開啟「${name}」：${getMessage(reason)}`)
    } finally {
      viewer.setEditable(true)
      setLoading(null)
    }
  }

  /** 回傳是否儲存成功。使用者取消選擇位置時也是 false。 */
  async function saveProject(): Promise<boolean> {
    const viewer = viewerRef.current
    if (!viewer || busy) return false
    if (viewer.isEmpty && !viewer.hasUnsavedChanges) {
      setError('場景裡沒有物件可以儲存。')
      return false
    }
    setError(null)
    setSavedMessage(null)
    setSaving(true)
    try {
      const baseName = model?.fileName.replace(/\.[^.]+$/, '') ?? '專案'
      const target = targetRef.current ?? (await chooseTarget(`${baseName}.zip`))
      if (!target) return false
      await target.prepare()
      const version = viewer.version
      await target.write(await packProject(viewer.takeSnapshot()))
      viewer.markSaved(version)
      targetRef.current = target
      setSavedMessage(target.savedMessage)
      return true
    } catch (reason) {
      // 檔案可能被移走或沒有權限，下次儲存時重新選位置。
      targetRef.current = null
      setError(`無法儲存專案：${getMessage(reason)}`)
      return false
    } finally {
      setSaving(false)
    }
  }

  function showIfcProgress(fileName: string, { stage, ratio }: IfcProgress) {
    setLoading({ fileName, label: IFC_STAGE_LABELS[stage], ratio })
  }

  // 對話框開著時，場景要保持不變。
  function undo() {
    if (!question) viewerRef.current?.undo()
  }

  function redo() {
    if (!question) viewerRef.current?.redo()
  }

  function handleModeChange(nextMode: TransformMode) {
    setMode(nextMode)
    viewerRef.current?.setTransformMode(nextMode)
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    void openExclusively((viewer) => openFiles(viewer, files))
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
    const files = [...event.dataTransfer.files]
    void openExclusively((viewer) => openFiles(viewer, files))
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
        <div className="header-buttons">
          <button type="button" disabled={busy} onClick={() => ifcInputRef.current?.click()}>
            開啟 IFC
          </button>
          <button type="button" disabled={busy} onClick={() => glbInputRef.current?.click()}>
            加入 GLB
          </button>
          <button type="button" disabled={busy} onClick={() => void handleOpenProjectClick()}>
            開啟專案
          </button>
          <button
            type="button"
            // 刪光物件後，空的場景還是可以存回原本的檔案。
            disabled={busy || (objects.length === 0 && !unsaved)}
            title="Ctrl+S 或 Cmd+S"
            onClick={() => void saveProject()}
          >
            儲存專案
          </button>
          <button
            type="button"
            disabled={!history.canUndo || !!loading}
            title="Ctrl+Z 或 Cmd+Z"
            onClick={undo}
          >
            上一步
          </button>
          <button
            type="button"
            disabled={!history.canRedo || !!loading}
            title="Ctrl+Y 或 Cmd+Y"
            onClick={redo}
          >
            下一步
          </button>
        </div>
        <input ref={ifcInputRef} type="file" accept=".ifc" hidden onChange={handleInputChange} />
        <input
          ref={glbInputRef}
          type="file"
          accept=".glb,.gltf,.bin,.png,.jpg,.jpeg,.webp"
          multiple
          hidden
          onChange={handleInputChange}
        />
        <input ref={projectInputRef} type="file" accept=".zip" hidden onChange={handleInputChange} />
        {model && (
          <p className="model-info">
            {model.fileName}，{model.elementCount} 個構件
          </p>
        )}
        {(saving || (savedMessage && !unsaved)) && (
          <p className="save-notice" role="status">
            {saving ? '儲存中…' : savedMessage}
          </p>
        )}
        {unsaved && !saving && <p className="unsaved-notice">有未儲存的變更</p>}
      </header>
      <div className="app-body">
        <ObjectPanel
          objects={objects}
          selection={selection}
          disabled={!!loading}
          onSelect={(id) => viewerRef.current?.selectObject(id)}
          onHiddenChange={(id, hidden) => viewerRef.current?.setHidden(id, hidden)}
          onDelete={(id) => viewerRef.current?.deleteObject(id)}
        />
        <main className="app-main">
          <Viewport
            viewerRef={viewerRef}
            onSelectionChange={setSelection}
            onTransformChange={setTransform}
            onHistoryChange={setHistory}
            onObjectsChange={setObjects}
            onUnsavedChange={setUnsaved}
          />
          <div className="view-tools">
            <button
              type="button"
              title="回到載入模型或開啟專案當時的視角"
              onClick={() => viewerRef.current?.resetView()}
            >
              重設視角
            </button>
            <button type="button" aria-expanded={showHelp} onClick={() => setShowHelp(!showHelp)}>
              操作說明
            </button>
            {showHelp && <HelpPanel />}
          </div>
          {objects.length === 0 && !loading && !dragging && (
            <div className="empty-start">
              <p>把 .ifc 檔案或專案檔拖放到這裡，或用上方的按鈕開啟</p>
              <button
                type="button"
                className="primary-button"
                disabled={busy}
                onClick={() => void openExclusively(loadSample)}
              >
                載入範例模型
              </button>
            </div>
          )}
          {objects.length > 0 && !selection && !loading && (
            <p className="empty-hint">點選物件，就能移動、旋轉或縮放</p>
          )}
          {selection && (
            <SelectionToolbar
              selection={selection}
              mode={mode}
              transform={transform}
              onModeChange={handleModeChange}
              onPositionChange={(position) => viewerRef.current?.moveSelectionTo(position)}
              onRotationChange={(angles) => viewerRef.current?.rotateSelectionTo(angles)}
              onAxisScaleChange={(scale) => viewerRef.current?.scaleSelectionTo(scale)}
              onScaleChange={(value) => viewerRef.current?.scaleSelection(value)}
              onScaleFinish={() => viewerRef.current?.finishScaling()}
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
          {dragging && !busy && <div className="drop-overlay">放開以載入檔案</div>}
        </main>
      </div>
      {question && <UnsavedDialog message={question.message} onAnswer={question.answer} />}
    </div>
  )
}

function getMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason)
}
