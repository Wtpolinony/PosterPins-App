import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Copy, Layers, PenLine, Plus, Trash2, X } from 'lucide-react'
import { newBoard, uid, type Board, type Library, type Change } from './db'
import { keys, layouts, tilts } from './themes'
import { Shuffle, Grid2x2, BrickWall, Columns3 } from 'lucide-react'

export function Modal({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-content">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2>{title}</h2>
          <button className="icon" aria-label="Закрыть" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({
  title,
  children,
  ok,
  close,
  label = 'Удалить',
}: {
  title: string
  children: ReactNode
  ok: () => void
  close: () => void
  label?: string
}) {
  return (
    <Modal title={title} close={close}>
      <p className="muted">{children}</p>
      <div className="actions">
        <button className="btn" onClick={close}>
          Отмена
        </button>
        <button className="btn danger" onClick={ok}>
          {label}
        </button>
      </div>
    </Modal>
  )
}

export function Popup({
  children,
  close,
  className = '',
}: {
  children: ReactNode
  close: () => void
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!ref.current?.parentElement?.contains(e.target as Node)) close()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [close])
  return (
    <div ref={ref} className={'panel popup ' + className}>
      {children}
    </div>
  )
}

type Props = { data: Library; b: Board; change: Change }
export function BoardSwitcher({ data, b, change }: Props) {
  const [menu, setMenu] = useState(false)
  const [dialog, setDialog] = useState<'new' | 'rename' | 'delete'>()
  const [name, setName] = useState('')
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [b.id])
  const roots = data.boards.filter((v) => !v.parent)
  const items = roots.flatMap((v, i) => [
    { v, n: String(i + 1) },
    ...data.boards.filter((m) => m.parent === v.id).map((v, j) => ({ v, n: `${i + 1}.${j + 1}` })),
  ])
  function apply(boards: Board[], id = b.id) {
    change({ ...data, boards, active: id })
    setMenu(false)
    setDialog(undefined)
  }
  function mirror() {
    // У зеркала собственные объекты. Идентификаторы булавок уникальны в пределах одной доски.
    const copy = {
      ...structuredClone(b),
      id: uid(),
      parent: b.parent ?? b.id,
      name: b.name + ' · Зеркало',
    }
    apply([...data.boards, copy], copy.id)
  }
  function remove() {
    const remaining = data.boards
      .filter((v) => v !== b)
      .map((v) => (v.parent === b.id ? { ...v, parent: null } : v))
    if (!remaining.length) remaining.push(newBoard('Моя доска'))
    apply(remaining, b.parent ?? remaining[0].id)
  }
  return (
    <div className="switcher">
      <div className="board-list">
        {items.map(({ n, v }) => (
          <button
            key={v.id}
            ref={v === b ? active : undefined}
            title={n + ' — ' + v.name}
            className={'number ' + (v.parent ? 'mirror' : '')}
            aria-current={v === b}
            onClick={() => {
              if (v === b) setMenu(!menu)
              else apply(data.boards, v.id)
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <button
        aria-label="Создать доску"
        title="Создать доску"
        className="number create"
        onClick={() => {
          setMenu(false)
          setName('')
          setDialog('new')
        }}
      >
        <Plus size={19} />
      </button>
      <button className="board-name" aria-expanded={menu} title={b.name} onClick={() => setMenu(!menu)}>
        <span className="truncate">{b.name}</span>
        <ChevronDown size={16} />
      </button>
      {menu && (
        <Popup close={() => setMenu(false)} className="boards-menu">
          <strong className="block p-2 wrap-anywhere">{b.name}</strong>
          <button onClick={mirror}>
            <Copy />
            Создать зеркало
          </button>
          <button
            onClick={() => {
              setMenu(false)
              setName(b.name)
              setDialog('rename')
            }}
          >
            <PenLine />
            Переименовать
          </button>
          {b.parent && (
            <button
              onClick={() => apply([...data.boards.filter((v) => v !== b), { ...b, parent: null }])}
            >
              <Layers />
              Сделать основной доской
            </button>
          )}
          <button
            className="delete"
            onClick={() => {
              setMenu(false)
              setDialog('delete')
            }}
          >
            <Trash2 />
            Удалить {b.parent ? 'зеркало' : 'доску'}
          </button>
        </Popup>
      )}
      {dialog === 'delete' && (
        <Confirm
          close={() => setDialog(undefined)}
          title={b.parent ? 'Удалить зеркало?' : 'Удалить доску?'}
          ok={remove}
        >
          «{b.name}» и всё её содержимое будут удалены.{' '}
          {data.boards.some((v) => v.parent === b.id) && 'Зеркала станут самостоятельными досками.'}
        </Confirm>
      )}
      {dialog && dialog !== 'delete' && (
        <Modal
          close={() => setDialog(undefined)}
          title={dialog === 'new' ? 'Новая доска' : 'Переименовать'}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              if (dialog === 'new') {
                const next = newBoard(name.trim())
                apply([...data.boards, next], next.id)
              } else apply(data.boards.map((v) => (v === b ? { ...v, name: name.trim() } : v)))
            }}
          >
            <label>
              Название доски
              <input
                autoFocus
                className="input"
                placeholder="Например, Хорроры 80-х"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={70}
              />
            </label>
            <div className="actions">
              <button className="btn primary" disabled={!name.trim()}>
                {dialog === 'new' ? 'Создать' : 'Сохранить'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
const icons = { chaos: Shuffle, grid: Grid2x2, rows: BrickWall, columns: Columns3 }
export function LayoutMenu({ board, set }: { board: Board; set: (patch: Partial<Board>) => void }) {
  const [open, toggle] = useState(false),
    { layout } = board,
    Icon = icons[layout]
  return (
    <div className="relative layout">
      <button
        onClick={() => toggle(!open)}
        className="layout-btn"
        aria-expanded={open}
        aria-label={'Расположение — ' + layouts[layout]}
      >
        <Icon size={18} />
        <span>
          {layout === 'rows' ? 'По рядам' : layout === 'columns' ? 'По столбцам' : layouts[layout]}
        </span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <Popup close={() => toggle(false)}>
          {keys(layouts).map((l) => {
            const Icon = icons[l]
            return (
              <button
                key={l}
                aria-pressed={layout === l}
                onClick={() => {
                  set({ layout: l })
                  toggle(false)
                }}
              >
                <Icon />
                {layouts[l]}
              </button>
            )
          })}
          {layout === 'chaos' ? (
            <label className="layout-option tension">
              Наклон
              <select
                aria-label="Наклон постеров"
                value={board.tiltMode}
                onChange={(e) => {
                  set({ tiltMode: e.target.value as Board['tiltMode'] })
                  toggle(false)
                }}
              >
                {keys(tilts).map((k) => (
                  <option key={k} value={k}>
                    {tilts[k]}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="layout-option tension">
              Колонки
              <select
                aria-label="Количество колонок"
                value={board.gridColumns}
                onChange={(e) => {
                  set({ gridColumns: Number(e.target.value) })
                  toggle(false)
                }}
              >
                <option value="0">Авто</option>
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          )}
        </Popup>
      )}
    </div>
  )
}
