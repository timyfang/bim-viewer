/**
 * 專案檔的存放位置。
 *
 * 支援 File System Access API 的瀏覽器（Chrome / Edge 86+）可以直接覆寫同一個檔案。
 * 其他瀏覽器，或不是用 https、localhost 開啟時，改為每次下載。
 */
export interface ProjectTarget {
  /** 寫入成功後顯示給使用者的訊息。 */
  savedMessage: string
  /** 能不能確定檔案真的寫入了。下載時使用者可能取消，網頁無從得知。 */
  canConfirmWrite: boolean
  /** 確認可以寫入。瀏覽器可能會詢問使用者，所以要在按鍵或點擊後立刻呼叫。 */
  prepare: () => Promise<void>
  write: (data: ArrayBuffer) => Promise<void>
}

interface WritableFileHandle extends FileSystemFileHandle {
  queryPermission(options: { mode: 'readwrite' }): Promise<PermissionState>
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>
}

interface FilePickerOptions {
  types: { description: string; accept: Record<string, string[]> }[]
}

declare global {
  interface Window {
    showSaveFilePicker?: (
      options: FilePickerOptions & { suggestedName: string },
    ) => Promise<WritableFileHandle>
    showOpenFilePicker?: (options: FilePickerOptions) => Promise<WritableFileHandle[]>
  }
}

const PICKER_OPTIONS: FilePickerOptions = {
  types: [{ description: 'BIM 檢視器專案', accept: { 'application/zip': ['.zip'] } }],
}

/**
 * 讓使用者選擇儲存位置，取消時回傳 null。
 * 瀏覽器規定要在按鍵或點擊後立刻呼叫，前面不能先做耗時的事。
 */
export async function chooseTarget(suggestedName: string): Promise<ProjectTarget | null> {
  if (!window.showSaveFilePicker) return createDownloadTarget(suggestedName)
  const handle = await ignoreCancel(
    window.showSaveFilePicker({ ...PICKER_OPTIONS, suggestedName }),
  )
  return handle && createFileTarget(handle)
}

export const canPickProject = () => !!window.showOpenFilePicker

export interface PickedProject {
  name: string
  /** 真正要讀取時才呼叫。太早取得的話，檔案之後被改寫就不能讀了。 */
  getFile: () => Promise<File>
  /** 之後儲存會覆寫同一個檔案。不知道檔案位置時是 null。 */
  target: ProjectTarget | null
}

/** 讓使用者選擇要開啟的專案檔，取消時回傳 null。 */
export async function pickProject(): Promise<PickedProject | null> {
  const handles = await ignoreCancel(window.showOpenFilePicker!(PICKER_OPTIONS))
  if (!handles) return null
  const [handle] = handles
  return {
    name: handle.name,
    getFile: () => handle.getFile(),
    target: createFileTarget(handle),
  }
}

function createFileTarget(handle: WritableFileHandle): ProjectTarget {
  return {
    savedMessage: `已儲存到 ${handle.name}`,
    canConfirmWrite: true,
    async prepare() {
      const mode = { mode: 'readwrite' } as const
      const granted =
        (await handle.queryPermission(mode)) === 'granted' ||
        (await handle.requestPermission(mode)) === 'granted'
      if (!granted) throw new Error('沒有寫入這個檔案的權限。')
    },
    async write(data) {
      // 內容先寫到暫存檔，close() 成功後才取代原本的檔案，中途失敗不會損壞舊檔。
      try {
        const writable = await handle.createWritable()
        await writable.write(data)
        await writable.close()
      } catch (error) {
        console.error(error)
        throw new Error(getWriteErrorMessage(error))
      }
    },
  }
}

function createDownloadTarget(name: string): ProjectTarget {
  return {
    // 檔名重複時瀏覽器會自動改名，所以不說「已儲存到」。
    savedMessage: `已開始下載 ${name}`,
    canConfirmWrite: false,
    async prepare() {},
    async write(data) {
      const url = URL.createObjectURL(new Blob([data], { type: 'application/zip' }))
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.click()
      // 立刻釋放的話，有些瀏覽器會來不及開始下載。
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    },
  }
}

function getWriteErrorMessage(error: unknown): string {
  switch (error instanceof DOMException && error.name) {
    case 'NotFoundError':
      return '原本的檔案已被移動或刪除，請再儲存一次並重新選擇位置。'
    case 'NotAllowedError':
      return '沒有寫入這個檔案的權限。'
    case 'QuotaExceededError':
      return '磁碟空間不足。'
    default:
      return '寫入檔案時發生錯誤。'
  }
}

async function ignoreCancel<T>(picking: Promise<T>): Promise<T | null> {
  try {
    return await picking
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null
    throw error
  }
}
