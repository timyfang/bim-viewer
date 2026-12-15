// 只宣告測試用到的部分，不用為此安裝 @types/node。
declare module 'node:test' {
  export function test(name: string, run: () => void | Promise<void>): Promise<void>
  export function afterEach(run: () => void): void
  export function describe(name: string, define: () => void): void
}

declare module 'node:assert/strict' {
  export function equal(actual: unknown, expected: unknown, message?: string): void
  export function notEqual(actual: unknown, expected: unknown, message?: string): void
  export function deepEqual(actual: unknown, expected: unknown, message?: string): void
  export function ok(value: unknown, message?: string): asserts value
}
