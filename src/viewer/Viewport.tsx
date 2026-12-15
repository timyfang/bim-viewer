import { useEffect, useRef, useState } from 'react'
import { Viewer } from './Viewer'

export function Viewport() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let viewer: Viewer
    try {
      viewer = new Viewer(container)
    } catch (error) {
      console.error(error)
      setFailed(true)
      return
    }
    return () => viewer.dispose()
  }, [])

  return (
    <div ref={containerRef} className="viewport">
      {failed && (
        <p className="viewport-error" role="alert">
          無法啟動 3D 畫面。請確認瀏覽器已開啟 WebGL 和硬體加速，再重新整理頁面。
        </p>
      )}
    </div>
  )
}
