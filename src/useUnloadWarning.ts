import { useEffect, useEffectEvent } from 'react'

/** 有未儲存的變更時，關閉或重新整理頁面前讓瀏覽器先詢問。提示文字由瀏覽器決定，無法自訂。 */
export function useUnloadWarning(hasUnsavedChanges: () => boolean) {
  const handleBeforeUnload = useEffectEvent((event: BeforeUnloadEvent) => {
    if (!hasUnsavedChanges()) return
    event.preventDefault()
    // Chrome 119 以前只看 returnValue，不理會 preventDefault()。
    event.returnValue = true
  })

  useEffect(() => {
    const listener = (event: BeforeUnloadEvent) => handleBeforeUnload(event)
    window.addEventListener('beforeunload', listener)
    return () => window.removeEventListener('beforeunload', listener)
  }, [])
}
