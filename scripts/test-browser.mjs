// 在指定的瀏覽器走一遍完整流程，用來確認不同品牌和版本都能使用。
// 用法：npm run build && npm run test:browser -- "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
// 使用暫存的設定檔，不會動到原本的瀏覽器資料。操作都是送出滑鼠和鍵盤事件，結果從畫面上的文字讀取。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve as resolvePath } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { preview } from 'vite'

const [browserPath, ...browserFlags] = process.argv.slice(2)
if (!browserPath || !existsSync(browserPath)) {
  console.error('請指定瀏覽器的執行檔，例如 npm run test:browser -- /usr/bin/microsoft-edge')
  process.exit(1)
}

// 範例的視角會依視窗大小調整，固定大小，下面的座標才會對到同樣的位置。
const VIEWPORT = { width: 1100, height: 768 }
const WALL = { x: 687, y: 481 }
const MOVE_HANDLE = { x: 748, y: 502 }
const ROTATE_HANDLE = { x: 740, y: 538 }
const CTRL = 2
const SAMPLES = resolvePath('public/samples')

const folder = await mkdtemp(join(tmpdir(), 'bim-viewer-'))
const server = await preview({ preview: { port: 0, host: 'localhost' }, logLevel: 'silent' })
const url = server.resolvedUrls.local[0]
const browser = spawn(
  browserPath,
  [
    '--headless',
    '--remote-debugging-pipe',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--user-data-dir=${join(folder, 'profile')}`,
    ...browserFlags,
  ],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
)
const browserClosed = new Promise((resolve) => browser.once('exit', resolve))

const problems = []
const pending = new Map()
let lastId = 0
let sessionId
let received = ''
browser.stdio[4].on('data', (chunk) => {
  received += chunk
  const messages = received.split('\0')
  received = messages.pop()
  for (const message of messages.map((text) => JSON.parse(text))) {
    if (message.id) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(message.error.message))
      else resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown') {
      const { exceptionDetails } = message.params
      problems.push(exceptionDetails.exception?.description ?? exceptionDetails.text)
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      problems.push(message.params.args.map((arg) => arg.description ?? arg.value).join(' '))
    } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      problems.push(message.params.entry.text)
    }
  }
})

/** 對整個瀏覽器下指令。 */
function sendToBrowser(method, params = {}, session = undefined) {
  const id = ++lastId
  browser.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId: session })}\0`)
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}

/** 對測試的分頁下指令。 */
const send = (method, params) => sendToBrowser(method, params, sessionId)

async function evaluate(expression) {
  const options = { expression, awaitPromise: true, returnByValue: true }
  const { result, exceptionDetails } = await send('Runtime.evaluate', options)
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}

async function waitFor(description, expression, seconds = 60) {
  const deadline = Date.now() + seconds * 1000
  while (!(await evaluate(expression))) {
    if (Date.now() > deadline) throw new Error(`等不到：${description}。畫面訊息：${await getError()}`)
    await wait(100)
  }
}

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
const getError = () => evaluate(`document.querySelector('.error-banner p')?.textContent ?? '沒有'`)
/** 移動時是座標，旋轉時是角度，縮放時是各方向的大小。 */
const getAxisValues = () =>
  evaluate(`[...document.querySelectorAll('.axis-field input')].map((input) => input.value).join()`)
const getSelection = () => evaluate(`document.querySelector('.selection-name')?.textContent ?? ''`)
const countRows = () => evaluate(`document.querySelectorAll('.object-row').length`)
const getScale = () => evaluate(`document.querySelector('.scale-slider .number-field').value`)
const isUnsaved = () => evaluate(`!!document.querySelector('.unsaved-notice')`)

async function mouse(type, { x, y }, buttons) {
  // 按住移動時也要標明左鍵，否則瀏覽器會以為已經放開，游標離開拉桿後就拖不動。
  const button = type === 'mouseMoved' && buttons === 0 ? 'none' : 'left'
  await send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: 1 })
}

async function click(point) {
  await mouse('mouseMoved', point, 0)
  await mouse('mousePressed', point, 1)
  await mouse('mouseReleased', point, 0)
  await wait(300)
}

/** halfway 在拖到一半、還沒放開時執行。 */
async function drag(from, dx, dy, halfway = async () => {}) {
  await mouse('mouseMoved', from, 0)
  await mouse('mousePressed', from, 1)
  for (const ratio of [0.25, 0.5, 0.75, 1]) {
    await mouse('mouseMoved', { x: from.x + dx * ratio, y: from.y + dy * ratio }, 1)
    await wait(30)
    if (ratio === 0.5) await halfway()
  }
  await mouse('mouseReleased', { x: from.x + dx, y: from.y + dy }, 0)
  await wait(300)
}

/** 元素在畫面上的中心。 */
function locate(element) {
  return evaluate(`(() => {
    const { left, top, width, height } = (${element}).getBoundingClientRect()
    return { x: left + width / 2, y: top + height / 2 }
  })()`)
}

const button = (text) =>
  `[...document.querySelectorAll('button')].find((item) => item.textContent.trim() === '${text}')`
const row = (name) =>
  `[...document.querySelectorAll('.object-row')].find((item) => item.textContent === '${name}')`
const clickElement = async (element) => click(await locate(element))

async function press(key, code, modifiers = 0) {
  const keyCode = { Delete: 46, Enter: 13, Shift: 16 }[key] ?? key.toUpperCase().charCodeAt(0)
  const event = { key, code, modifiers, windowsVirtualKeyCode: keyCode }
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
  await wait(300)
}

/** 在欄位輸入數字，取代原本的內容。 */
async function enterNumber(element, text) {
  // 欄位已經有焦點時，再點一次不會全選。
  await evaluate('document.activeElement.blur()')
  await clickElement(element)
  await send('Input.insertText', { text })
  await press('Enter', 'Enter')
}

async function openPage() {
  await send('Page.navigate', { url })
  await waitFor('頁面載入', `document.readyState === 'complete' && !!${button('載入範例模型')}`)
}

/** 在檔案選擇欄位選取磁碟上的檔案。extension 是欄位接受的第一種副檔名。 */
async function chooseFile(extension, path) {
  const { root } = await send('DOM.getDocument')
  const selector = `input[type="file"][accept^="${extension}"]`
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector })
  await send('DOM.setFileInputFiles', { nodeId, files: [path] })
}

async function openProject(path) {
  await openPage()
  await chooseFile('.zip', path)
  await waitFor('專案開啟完成', `document.querySelectorAll('.object-row').length === 12`)
  await wait(1000)
}

/** 模擬不支援直接寫入檔案的瀏覽器，按 Ctrl+S 下載專案檔，回傳路徑。 */
async function downloadProject() {
  const downloadPath = join(folder, 'downloads')
  await mkdir(downloadPath)
  await sendToBrowser('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath })
  await evaluate('delete window.showSaveFilePicker')
  await press('s', 'KeyS', CTRL)
  for (let i = 0; i < 300; i++) {
    const name = (await readdir(downloadPath)).find((file) => file.endsWith('.zip'))
    if (name) return join(downloadPath, name)
    await wait(100)
  }
  throw new Error(`沒有下載專案檔。畫面訊息：${await getError()}`)
}

const readManifest = async (path) =>
  JSON.parse(strFromU8(unzipSync(await readFile(path))['project.json']))

/** 按 Ctrl+S，等到存檔完成，再把寫入的檔案複製到 path。 */
async function saveTo(path) {
  // 上一次的訊息會留在畫面上幾秒，要等它消失，才能確定看到的是這一次的結果。
  await waitFor('上一次的訊息消失', `!document.querySelector('.save-notice')`)
  await press('s', 'KeyS', CTRL)
  await waitFor('存檔完成', `/已儲存/.test(document.querySelector('.save-notice')?.textContent)`)
  const dataUrl = await evaluate(`window.handle.getFile().then((file) => new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.readAsDataURL(file)
  }))`)
  await writeFile(path, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'))
}

/** 專案檔裡旋轉過、縮放過和隱藏的構件各有幾個。 */
async function countEdits(path) {
  const { elements } = (await readManifest(path)).ifc
  return {
    rotated: elements.filter(({ rotation }) => Math.abs(rotation[3]) < 0.999).length,
    scaled: elements.filter(({ scale }) => scale.some((value) => value !== 1)).length,
    hidden: elements.filter(({ hidden }) => hidden).length,
  }
}

async function step(name, run) {
  await run()
  assert.deepEqual(problems, [], 'console 不能有錯誤')
  console.log(`  ✓ ${name}`)
}

async function runAll() {
  const { product, userAgent } = await sendToBrowser('Browser.getVersion')
  console.log(`${product}，${userAgent}`)
  const { targetId } = await sendToBrowser('Target.createTarget', { url: 'about:blank' })
  const attached = await sendToBrowser('Target.attachToTarget', { targetId, flatten: true })
  sessionId = attached.sessionId
  for (const domain of ['Page', 'Runtime', 'Log', 'DOM']) await send(`${domain}.enable`)
  await send('Emulation.setDeviceMetricsOverride', {
    ...VIEWPORT,
    deviceScaleFactor: 1,
    mobile: false,
  })

  const renderer = await evaluate(`(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '不明'
  })()`)
  console.log(`繪圖：${renderer}`)
  await step('開啟頁面，沒有東西時不能儲存', async () => {
    await openPage()
    assert.equal(await evaluate(`${button('儲存專案')}.disabled`), true)
  })
  await step('載入範例模型', async () => {
    await clickElement(button('載入範例模型'))
    await waitFor('範例載入完成', `document.querySelectorAll('.object-row').length === 12`)
    await wait(1000)
    assert.equal(await isUnsaved(), false)
  })
  await step('轉動和縮放視角，再重設視角', async () => {
    // 只比對 3D 畫面，不包含按鈕。按過的按鈕，圓角的像素可能有極小的差異。
    const clip = { x: 240, y: 110, width: 860, height: 658, scale: 1 }
    const before = await screenshot(clip)
    await drag({ x: 700, y: 180 }, 120, 40)
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 400, y: 300, deltaX: 0, deltaY: 600 })
    await wait(1500)
    assert.ok(!(await screenshot(clip)).equals(before), '視角要有改變')
    await clickElement(button('重設視角'))
    assert.ok((await screenshot(clip)).equals(before), '重設後要和載入時完全相同')
  })
  await step('在 3D 畫面點選左牆', async () => {
    await click(WALL)
    assert.equal(await getSelection(), 'house - outer wall - house left')
    assert.equal(await getAxisValues(), '3.100,6.000,1.563')
  })
  await step('拖控制桿移動，Ctrl+Z 復原，Ctrl+Y 重做', async () => {
    await drag(MOVE_HANDLE, 63, 22)
    const moved = await getAxisValues()
    assert.notEqual(moved, '3.100,6.000,1.563')
    assert.equal(await isUnsaved(), true)
    await press('z', 'KeyZ', CTRL)
    assert.equal(await getAxisValues(), '3.100,6.000,1.563')
    assert.equal(await isUnsaved(), false)
    await press('y', 'KeyY', CTRL)
    assert.equal(await getAxisValues(), moved)
  })
  await step('拖控制桿旋轉，再輸入角度', async () => {
    await clickElement(button('旋轉'))
    await drag(ROTATE_HANDLE, 50, 0)
    const [x, y, z] = (await getAxisValues()).split(',').map(Number)
    assert.ok(x === 0 && y === 0 && z !== 0, '只繞垂直的 Z 軸旋轉')
    await enterNumber(`document.querySelectorAll('.axis-field input')[2]`, '30')
    assert.equal(await getAxisValues(), '0.0,0.0,30.0')
  })
  await step('用拉桿縮放，途中按 Shift 仍然只算一個步驟', async () => {
    await clickElement(button('縮放'))
    const slider = await locate(`document.querySelector('.scale-slider input')`)
    await drag(slider, -28, 0, () => press('Shift', 'ShiftLeft'))
    const scaled = await getScale()
    assert.notEqual(scaled, '100.0')
    await press('z', 'KeyZ', CTRL)
    assert.equal(await getScale(), '100.0')
    await press('y', 'KeyY', CTRL)
    assert.equal(await getScale(), scaled)
  })
  await step('輸入大小，以及單一方向的大小', async () => {
    await enterNumber(`document.querySelector('.scale-slider .number-field')`, '50')
    assert.equal(await getAxisValues(), '50.0,50.0,50.0')
    await enterNumber(`document.querySelectorAll('.axis-field input')[2]`, '80')
    assert.equal(await getAxisValues(), '50.0,50.0,80.0')
  })
  await step('隱藏屋頂', async () => {
    await clickElement(`${row('house - roof - slab left')}.querySelector('.icon-button')`)
    assert.equal(await evaluate(`document.querySelectorAll('.object-name:disabled').length`), 1)
  })
  await writeFile(`${folder}/edited.png`, await screenshot())

  const saved = join(folder, 'saved.zip')
  await step('Ctrl+S 直接寫入檔案，修改後再存不再詢問位置', async () => {
    // 無法操作系統的選檔視窗，改用瀏覽器內部的檔案，寫入的方式相同。
    await evaluate(`
      window.asked = 0
      window.showSaveFilePicker = async () => {
        window.asked++
        const folder = await navigator.storage.getDirectory()
        return (window.handle = await folder.getFileHandle('project.zip', { create: true }))
      }
    `)
    await saveTo(saved)
    assert.equal(await isUnsaved(), false)
    assert.deepEqual(await countEdits(saved), { rotated: 1, scaled: 1, hidden: 1 })
    await clickElement(`${row('house - roof - slab right')}.querySelector('.icon-button')`)
    await saveTo(saved)
    assert.deepEqual(await countEdits(saved), { rotated: 1, scaled: 1, hidden: 2 })
    assert.equal(await evaluate('window.asked'), 1)
  })
  await step('重新整理後開啟專案，隱藏的屋頂維持隱藏', async () => {
    await openProject(saved)
    assert.equal(await evaluate(`document.querySelectorAll('.object-name:disabled').length`), 2)
  })
  await step('不支援直接寫入時改為下載，內容和直接寫入的完全相同', async () => {
    const downloaded = await downloadProject()
    assert.deepEqual(await readManifest(downloaded), await readManifest(saved))
    await openProject(downloaded)
  })
  await step('刪除樹，再復原', async () => {
    await clickElement(`${row('BasePalmTree01')}.querySelector('.object-name')`)
    assert.equal(await getAxisValues(), '2.200,11.200,-1.300')
    await press('Delete', 'Delete')
    assert.equal(await countRows(), 11)
    await press('z', 'KeyZ', CTRL)
    assert.equal(await countRows(), 12)
    assert.equal(await getAxisValues(), '2.200,11.200,-1.300')
  })
  await step('輸入座標，用輸入法組字時按 Ctrl+Z 不會復原', async () => {
    const field = `document.querySelector('.axis-field input')`
    await enterNumber(field, '-3.5')
    assert.equal(await getAxisValues(), '-3.500,11.200,-1.300')
    await evaluate(`${field}.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Process', code: 'KeyZ', ctrlKey: true, isComposing: true, bubbles: true, cancelable: true,
    }))`)
    await wait(300)
    assert.equal(await getAxisValues(), '-3.500,11.200,-1.300')
  })
  await step('用檔案加入 GLB', async () => {
    await chooseFile('.glb', join(SAMPLES, 'BasePalmTree01.glb'))
    await waitFor('GLB 載入完成', `document.querySelectorAll('.object-row').length === 13`)
  })
  await step('有未儲存的變更時，換另一個 IFC 前先詢問', async () => {
    await chooseFile('.ifc', join(SAMPLES, 'wall-with-opening-and-window.ifc'))
    await waitFor('詢問視窗', `!!document.querySelector('dialog[open]')`)
    await clickElement(button('不儲存'))
    // 新的 IFC 有 2 個構件，加上保留的 2 棵樹。
    await waitFor('IFC 載入完成', `document.querySelectorAll('.object-row').length === 4`)
  })
}

async function screenshot(clip) {
  const { data } = await send('Page.captureScreenshot', { format: 'png', clip })
  return Buffer.from(data, 'base64')
}

try {
  await runAll()
  console.log('全部通過')
} catch (error) {
  console.error(`  ✗ ${error.message}`)
  if (problems.length > 0) console.error(problems.join('\n'))
  await screenshot().then((png) => writeFile('test-browser-failure.png', png), () => {})
  process.exitCode = 1
} finally {
  if (process.env.SCREENSHOT && existsSync(`${folder}/edited.png`)) {
    await writeFile(process.env.SCREENSHOT, await readFile(`${folder}/edited.png`))
  }
  browser.kill()
  await browserClosed
  await server.close()
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
