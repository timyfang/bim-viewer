import { useEffect, useEffectEvent } from 'react'

/**
 * 按下 Ctrl（macOS 是 Cmd）加 letter 時執行 onPress，並擋下瀏覽器原本的功能。
 * shift 是 true 時，要同時按住 Shift。
 */
export function useCtrlShortcut(letter: string, onPress: () => void, shift = false) {
  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.shiftKey !== shift || !isCtrlShortcut(event, letter)) return
    event.preventDefault()
    // 按住不放會連續觸發，只處理第一次。
    if (!event.repeat) onPress()
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

/** 是不是 Ctrl（macOS 是 Cmd）加 letter，不檢查 Shift。 */
export function isCtrlShortcut(event: KeyboardEvent, letter: string): boolean {
  const { key, code, ctrlKey, metaKey, altKey } = event
  if (!(ctrlKey || metaKey) || altKey) return false
  // 使用注音等輸入法時，key 可能不是英文字母，改看實體按鍵。
  return /^[a-z]$/i.test(key)
    ? key.toLowerCase() === letter
    : code === `Key${letter.toUpperCase()}`
}
