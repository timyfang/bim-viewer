import { useEffect, useEffectEvent } from 'react'

/** Ctrl+S（macOS 是 Cmd+S）時執行 onSave，並擋下瀏覽器的「儲存網頁」。 */
export function useSaveShortcut(onSave: () => void) {
  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!isSaveShortcut(event)) return
    event.preventDefault()
    // 按住不放會連續觸發，只處理第一次。
    if (!event.repeat) onSave()
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

function isSaveShortcut({ key, code, ctrlKey, metaKey, altKey, shiftKey }: KeyboardEvent) {
  if (!(ctrlKey || metaKey) || altKey || shiftKey) return false
  // 使用注音等輸入法時，key 可能不是英文字母，改看實體按鍵。
  return /^[a-z]$/i.test(key) ? key.toLowerCase() === 's' : code === 'KeyS'
}
