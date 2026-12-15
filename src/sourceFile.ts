/** 使用者載入的原始檔案。內容一直留在記憶體，存專案時要一起打包。 */
export interface SourceFile {
  name: string
  data: ArrayBuffer
}

export async function readSourceFile(file: File): Promise<SourceFile> {
  return { name: file.name, data: await file.arrayBuffer() }
}
