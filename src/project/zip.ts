import type { ZipEntries, ZipRequest, ZipResponse } from './zip.worker'

/** 在 Worker 裡壓縮，大檔案才不會讓畫面停住。 */
export async function zip(entries: ZipEntries): Promise<ArrayBuffer> {
  const response = await runWorker({ kind: 'zip', entries })
  if (response.kind !== 'zipped') throw new Error('無法打包專案檔。')
  return response.data
}

export async function unzip(data: ArrayBuffer): Promise<ZipEntries> {
  const response = await runWorker({ kind: 'unzip', data })
  if (response.kind !== 'unzipped') throw new Error('檔案已損壞，無法解壓縮。')
  return response.entries
}

function runWorker(request: ZipRequest): Promise<ZipResponse> {
  const worker = new Worker(new URL('./zip.worker.ts', import.meta.url), { type: 'module' })
  return new Promise<ZipResponse>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<ZipResponse>) => {
      if (data.kind === 'error') console.warn('zip 處理失敗', data.message)
      resolve(data)
    }
    worker.onerror = (event) => {
      console.error('zip Worker 發生錯誤', event.message)
      reject(new Error('壓縮程式無法執行，請重新整理頁面再試一次。'))
    }
    worker.postMessage(request)
  }).finally(() => worker.terminate())
}
