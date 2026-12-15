import { useEffect, useRef } from 'react'

export type UnsavedAnswer = 'save' | 'discard' | 'cancel'

interface UnsavedDialogProps {
  /** 說明接下來會取代什麼。 */
  message: string
  onAnswer: (answer: UnsavedAnswer) => void
}

/** 取代場景前，詢問要怎麼處理未儲存的變更。 */
export function UnsavedDialog({ message, onAnswer }: UnsavedDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="unsaved-dialog"
      aria-labelledby="unsaved-title"
      // 按 Esc 等於取消。
      onCancel={(event) => {
        event.preventDefault()
        onAnswer('cancel')
      }}
    >
      <h2 id="unsaved-title">要先儲存目前的變更嗎？</h2>
      <p>{message}</p>
      <div className="dialog-buttons">
        <button type="button" onClick={() => onAnswer('cancel')}>
          取消
        </button>
        <button type="button" onClick={() => onAnswer('discard')}>
          不儲存
        </button>
        <button type="button" className="primary-button" onClick={() => onAnswer('save')}>
          儲存
        </button>
      </div>
    </dialog>
  )
}
