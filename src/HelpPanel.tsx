const SECTIONS: { title: string; items: [action: string, how: string][] }[] = [
  {
    title: '視角',
    items: [
      ['旋轉', '左鍵拖曳'],
      ['平移', '右鍵拖曳，或按住 Shift 用左鍵拖曳'],
      ['縮放', '滾輪'],
    ],
  },
  {
    title: '物件',
    items: [
      ['選取', '點一下物件，或點左側清單的名稱'],
      ['編輯', '選取後拖曳控制桿，用下方的按鈕切換移動、旋轉、縮放'],
      ['刪除', 'Delete，只能刪除加入的 GLB 物件'],
      ['取消選取', 'Esc，或點空白處'],
    ],
  },
  {
    title: '快捷鍵（macOS 用 Cmd）',
    items: [
      ['儲存專案', 'Ctrl+S'],
      ['上一步', 'Ctrl+Z'],
      ['下一步', 'Ctrl+Y 或 Ctrl+Shift+Z'],
    ],
  },
]

/** 操作說明。不會擋住 3D 畫面的操作，可以一邊看一邊試。 */
export function HelpPanel() {
  return (
    <section className="help-panel" aria-label="操作說明">
      {SECTIONS.map(({ title, items }) => (
        <div key={title}>
          <h2>{title}</h2>
          <dl>
            {items.map(([action, how]) => (
              <div key={action}>
                <dt>{action}</dt>
                <dd>{how}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  )
}
