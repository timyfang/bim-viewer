// 下載範例檔到 public/samples。它們不進 Git，從 Git 取得原始碼時需要執行一次。
// 網址鎖定在特定的 commit，並核對雜湊值，確保每次拿到的都是同一個檔案。
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const IFC_SOURCE =
  'https://raw.githubusercontent.com/buildingSMART/Certification-datasets/5030f652e85d3e679b392fcb38bfa3328d6d9f79/IFC 4.0.2.1 (IFC 4 ADD2 TC1)'
const GLB_SOURCE =
  'https://raw.githubusercontent.com/ToxSam/cc0-models-Polygonal-Mind/56db2d4088512531a070d0bf3eb9d284d077528d/projects/avatar-garden'

const SAMPLES = [
  {
    name: 'Building-Architecture.ifc',
    url: `${IFC_SOURCE}/Simple-Scene/Building-Architecture.ifc`,
    sha256: '8790a1e193e82b8e7e7f337ec2633cd40f2120590317a1443503a25b079e2e80',
  },
  {
    name: 'wall-with-opening-and-window.ifc',
    url: `${IFC_SOURCE}/ISO Spec - ReferenceView_V1.2/wall-with-opening-and-window.ifc`,
    sha256: '73b0e45d931d5dc13bfee5fdc7bd80f796526445458b2de74c4168d209097832',
  },
  {
    name: 'BasePalmTree01.glb',
    url: `${GLB_SOURCE}/BasePalmTree01.glb`,
    sha256: '194f24384f3d2648939cea27ad5883cf227fca8e457b88b322dc98b51b19f559',
  },
]

const folder = new URL('../public/samples/', import.meta.url)
const getHash = (data) => createHash('sha256').update(data).digest('hex')

await mkdir(folder, { recursive: true })
for (const { name, url, sha256 } of SAMPLES) {
  const path = new URL(name, folder)
  const existing = await readFile(path).catch(() => null)
  if (existing && getHash(existing) === sha256) {
    console.log(`${name}：已經有了`)
    continue
  }
  const response = await fetch(encodeURI(url))
  if (!response.ok) throw new Error(`無法下載 ${name}：HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  if (getHash(data) !== sha256) throw new Error(`${name} 的內容和預期不同，沒有儲存。`)
  await writeFile(path, data)
  console.log(`${name}：下載完成`)
}
