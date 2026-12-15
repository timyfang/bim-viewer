// 要最先載入，其他模組載入時就會用到這些瀏覽器介面。
import './browser'
import { afterEach } from 'node:test'
import { closeTestScenes } from './testScene'

afterEach(closeTestScenes)
await Promise.all(Object.values(import.meta.glob('./*.test.ts')).map((load) => load()))
