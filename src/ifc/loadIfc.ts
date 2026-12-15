import type { IfcElementData, IfcProgress, IfcWorkerMessage } from './types'

/**
 * 在 Web Worker 裡解析 IFC，主執行緒不會卡住。失敗時 Error 的訊息可以直接顯示給使用者。
 *
 * 每次載入都用新的 Worker，結束後就關閉：web-ifc 崩潰後無法繼續使用，
 * 而且 WASM 的記憶體只會增加，關閉 Worker 才會釋放。
 */
export function loadIfc(
  file: File,
  onProgress: (progress: IfcProgress) => void,
): Promise<IfcElementData[]> {
  const worker = new Worker(new URL('./ifc.worker.ts', import.meta.url), { type: 'module' })

  return new Promise<IfcElementData[]>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<IfcWorkerMessage>) => {
      if (data.kind === 'progress') onProgress(data.progress)
      else if (data.kind === 'done') resolve(data.elements)
      else reject(new Error(data.message))
    }
    worker.onerror = (event) => {
      console.error('IFC Worker 發生錯誤', event.message)
      reject(new Error('IFC 解析程式無法執行，請重新整理頁面再試一次。'))
    }
    worker.postMessage(file)
  }).finally(() => worker.terminate())
}
