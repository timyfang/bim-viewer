import { unzipSync, zipSync, type Zippable } from 'fflate'

/** zip 裡的路徑對應到檔案內容。 */
export type ZipEntries = Record<string, ArrayBuffer>
export type ZipRequest = { kind: 'zip'; entries: ZipEntries } | { kind: 'unzip'; data: ArrayBuffer }
export type ZipResponse =
  | { kind: 'zipped'; data: ArrayBuffer }
  | { kind: 'unzipped'; entries: ZipEntries }
  | { kind: 'error'; message: string }

/** 這些格式已經壓縮過，再壓一次只會變慢。 */
const ALREADY_COMPRESSED = /\.(glb|png|jpe?g|webp)$/i

self.onmessage = ({ data: request }: MessageEvent<ZipRequest>) => {
  try {
    if (request.kind === 'zip') {
      const files: Zippable = {}
      for (const [path, data] of Object.entries(request.entries)) {
        files[path] = [new Uint8Array(data), { level: ALREADY_COMPRESSED.test(path) ? 0 : 6 }]
      }
      const data = toArrayBuffer(zipSync(files))
      post({ kind: 'zipped', data }, [data])
    } else {
      const entries: ZipEntries = {}
      for (const [path, bytes] of Object.entries(unzipSync(new Uint8Array(request.data)))) {
        entries[path] = toArrayBuffer(bytes)
      }
      post({ kind: 'unzipped', entries }, Object.values(entries))
    }
  } catch (error) {
    post({ kind: 'error', message: String(error) })
  }
}

/** Uint8Array 可能只是較大 buffer 的一部分，這時要複製出剛好的大小。 */
function toArrayBuffer(bytes: Uint8Array<ArrayBuffer>): ArrayBuffer {
  return bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer
}

function post(message: ZipResponse, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer })
}
