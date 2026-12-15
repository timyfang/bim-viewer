import { strFromU8, unzipSync, zipSync, type Unzipped, type Zippable } from 'fflate'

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
      const files = unzipSync(new Uint8Array(request.data))
      assertChecksums(request.data, files)
      const entries: ZipEntries = {}
      for (const [path, bytes] of Object.entries(files)) {
        entries[path] = toArrayBuffer(bytes)
      }
      post({ kind: 'unzipped', entries }, Object.values(entries))
    }
  } catch (error) {
    post({ kind: 'error', message: String(error) })
  }
}

/**
 * fflate 解壓縮時不檢查 CRC，內容有幾個位元組損壞也會照常回傳。
 * 這裡讀取 zip 結尾的目錄，逐一比對每個檔案的 CRC。
 */
function assertChecksums(data: ArrayBuffer, files: Unzipped) {
  const view = new DataView(data)
  // unzipSync 已經成功，代表目錄一定存在而且完整。
  let end = data.byteLength - 22
  while (view.getUint32(end, true) !== 0x06054b50) end--
  const count = view.getUint16(end + 8, true)
  let entry = view.getUint32(end + 16, true)
  for (let i = 0; i < count; i++) {
    const isUtf8 = (view.getUint16(entry + 8, true) & 0x800) !== 0
    const nameLength = view.getUint16(entry + 28, true)
    const name = strFromU8(new Uint8Array(data, entry + 46, nameLength), !isUtf8)
    if (crc32(files[name]) !== view.getUint32(entry + 16, true)) {
      throw new Error(`${name} 的內容和 CRC 不符`)
    }
    entry += 46 + nameLength + view.getUint16(entry + 30, true) + view.getUint16(entry + 32, true)
  }
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1
  return value
})

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xff]
  return (crc ^ 0xffffffff) >>> 0
}

/** Uint8Array 可能只是較大 buffer 的一部分，這時要複製出剛好的大小。 */
function toArrayBuffer(bytes: Uint8Array<ArrayBuffer>): ArrayBuffer {
  return bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer : bytes.slice().buffer
}

function post(message: ZipResponse, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer })
}
