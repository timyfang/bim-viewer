/** 使用者載入的原始檔案。內容一直留在記憶體，存專案時要一起打包。 */
export interface SourceFile {
  name: string
  data: ArrayBuffer
}

export async function readSourceFile(file: File): Promise<SourceFile> {
  try {
    return { name: file.name, data: await file.arrayBuffer() }
  } catch (error) {
    console.error(error)
    throw new Error(`無法讀取 ${file.name}，檔案可能已被修改、移動或刪除。`)
  }
}
