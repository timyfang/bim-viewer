import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronIcon, EyeIcon, TrashIcon } from './icons'
import type { SceneObjectInfo, SceneObjectItem } from './viewer/sceneObject'

/** 每一列的高度固定，才能直接算出要顯示哪幾列。 */
const ROW_HEIGHT = 32
/** 名稱太長時省略中間。IFC 的名稱常常只有結尾不同，所以固定保留最後幾個字。 */
const NAME_TAIL_LENGTH = 12

type Row = { group: string; count: number } | { item: SceneObjectItem }

interface ObjectPanelProps {
  objects: SceneObjectItem[]
  selection: SceneObjectInfo | null
  disabled: boolean
  onSelect: (id: number) => void
  onHiddenChange: (id: number, hidden: boolean) => void
  onDelete: (id: number) => void
}

/** 左側的物件欄位，點標題可以收合，把空間留給 3D 畫面。 */
export function ObjectPanel(props: ObjectPanelProps) {
  const [open, setOpen] = useState(true)
  return (
    <aside className={open ? 'object-panel' : 'object-panel collapsed'} aria-label="物件清單">
      <button
        type="button"
        className="panel-toggle"
        title={open ? '收合物件清單' : '展開物件清單'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        物件
        <ChevronIcon direction={open ? 'left' : 'right'} />
      </button>
      {open && <ObjectList {...props} />}
    </aside>
  )
}

/**
 * 場景裡所有物件的清單，IFC 構件依類型分組。
 * 大模型有上萬個構件，所以只建立看得到的幾列。
 */
function ObjectList({
  objects,
  selection,
  disabled,
  onSelect,
  onHiddenChange,
  onDelete,
}: ObjectPanelProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, height: 0 })
  const rows = useMemo(() => createRows(objects), [objects])
  const selectedIndex = useMemo(
    () => rows.findIndex((row) => 'item' in row && row.item.info === selection),
    [rows, selection],
  )

  function updateView() {
    const list = listRef.current
    if (list) setView({ top: list.scrollTop, height: list.clientHeight })
  }

  useEffect(() => {
    const observer = new ResizeObserver(updateView)
    if (listRef.current) observer.observe(listRef.current)
    return () => observer.disconnect()
  }, [])

  // 在 3D 畫面選取物件時，把清單捲到它的位置。
  useEffect(() => {
    const list = listRef.current
    if (!list || selectedIndex < 0) return
    const top = selectedIndex * ROW_HEIGHT
    const bottom = top + ROW_HEIGHT
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [selectedIndex])

  const first = Math.floor(view.top / ROW_HEIGHT)
  const last = Math.ceil((view.top + view.height) / ROW_HEIGHT)

  return (
    <>
      {objects.length === 0 && <p className="object-panel-empty">載入模型後會列在這裡</p>}
      <div ref={listRef} className="object-list" onScroll={updateView}>
        <ul style={{ height: rows.length * ROW_HEIGHT, paddingTop: first * ROW_HEIGHT }}>
          {rows.slice(first, last).map((row) =>
            'item' in row ? (
              <ObjectRow
                key={row.item.id}
                item={row.item}
                selected={row.item.info === selection}
                disabled={disabled}
                onSelect={onSelect}
                onHiddenChange={onHiddenChange}
                onDelete={onDelete}
              />
            ) : (
              <li key={row.group} className="object-group" style={{ height: ROW_HEIGHT }}>
                {row.group}（{row.count}）
              </li>
            ),
          )}
        </ul>
      </div>
    </>
  )
}

interface ObjectRowProps extends Omit<ObjectPanelProps, 'objects' | 'selection'> {
  item: SceneObjectItem
  selected: boolean
}

function ObjectRow({
  item: { id, info, hidden },
  selected,
  disabled,
  onSelect,
  onHiddenChange,
  onDelete,
}: ObjectRowProps) {
  const visibilityLabel = `${hidden ? '顯示' : '隱藏'}「${info.name}」`
  const deleteLabel = `刪除「${info.name}」`
  return (
    <li className={selected ? 'object-row selected' : 'object-row'} style={{ height: ROW_HEIGHT }}>
      <button
        type="button"
        className="object-name"
        title={info.name}
        aria-pressed={selected}
        disabled={disabled || hidden}
        onClick={() => onSelect(id)}
      >
        <span className="name-head">{info.name.slice(0, -NAME_TAIL_LENGTH)}</span>
        <span>{info.name.slice(-NAME_TAIL_LENGTH)}</span>
      </button>
      <button
        type="button"
        className="icon-button"
        title={visibilityLabel}
        aria-label={visibilityLabel}
        disabled={disabled}
        onClick={() => onHiddenChange(id, !hidden)}
      >
        <EyeIcon hidden={hidden} />
      </button>
      {info.kind === 'glb' && (
        <button
          type="button"
          className="icon-button"
          title={deleteLabel}
          aria-label={deleteLabel}
          disabled={disabled}
          onClick={() => onDelete(id)}
        >
          <TrashIcon />
        </button>
      )}
    </li>
  )
}

function createRows(objects: SceneObjectItem[]): Row[] {
  const groups = new Map<string, SceneObjectItem[]>()
  for (const item of objects) {
    const group = item.info.kind === 'glb' ? 'GLB 物件' : item.info.type
    const items = groups.get(group)
    if (items) items.push(item)
    else groups.set(group, [item])
  }
  return [...groups].flatMap(([group, items]) => [
    { group, count: items.length },
    ...items.map((item) => ({ item })),
  ])
}
