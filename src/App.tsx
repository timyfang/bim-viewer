import { Viewport } from './viewer/Viewport'

export function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>BIM 3D 檢視器</h1>
      </header>
      <main className="app-main">
        <Viewport />
      </main>
    </div>
  )
}
