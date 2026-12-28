import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Hand,
  Maximize,
  Minus,
  MousePointer2,
  Pin,
  Plus,
  Redo2,
  Settings,
  StickyNote as NoteIcon,
  Undo2,
  Spline,
} from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { isTauri } from '@tauri-apps/api/core'
import {
  load,
  save,
  compactLibrary,
  uid,
  place,
  tilt,
  topZ,
  withoutPin,
  type Library,
  type Change,
  type Edit,
  type Poster,
  type Note,
} from './db'
import { BoardSwitcher, LayoutMenu, Popup } from './BoardSwitcher'
import { Palette, SettingsModal } from './SettingsModal'
import { WishlistStack, AddFilm } from './WishlistStack'
import { PosterCard } from './PosterCard'
import { StickyNote } from './StickyNote'
import { useStrings, type Tool } from './StringsLayer'
import { clamp, W, H, N, noteColors, pinColors, type Point, type Pose } from './themes'
import './styles.css'

function App() {
  const [data, setData] = useState<Library>()
  const [error, setError] = useState('')
  const [stored, markStored] = useState<Library>()
  const [retry, setRetry] = useState(0)
  const queue = useRef(Promise.resolve())
  const past = useRef<Library[]>([]),
    future = useRef<Library[]>([])
  useEffect(() => {
    load()
      .then(setData)
      .catch(() =>
        setError(
          'Не удалось открыть локальную коллекцию. Проверьте доступ к IndexedDB и перезапустите приложение.',
        ),
      )
  }, [])
  useLayoutEffect(() => {
    if (!data || stored === data) return
    const protect = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', protect)
    return () => window.removeEventListener('beforeunload', protect)
  }, [data, stored])
  useLayoutEffect(() => {
    if (!data) return
    // Сериализуем записи, чтобы более раннее сохранение не затёрло последнее.
    queue.current = queue.current
      .then(() => save(data))
      .then(() => {
        markStored(data)
        setError('')
      })
      .catch(() => {
        setError('Изменения не сохранены. Проверьте свободное место и сделайте экспорт в настройках.')
      })
  }, [data, retry])
  function change(next: Library) {
    if (!data) return
    past.current = [...past.current.slice(-24), data]
    future.current = []
    setData(compactLibrary(next))
  }
  function history(redo: boolean) {
    const from = redo ? future : past,
      to = redo ? past : future
    if (!data || !from.current.length) return
    to.current.push(data)
    setData(from.current.pop()!)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input,select,.editor,dialog')) return
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
        e.preventDefault()
        history(e.shiftKey)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <>
      {data && (
        <Desk
          saved={stored === data}
          key={data.active}
          data={data}
          change={change}
          undo={past.current.length ? () => history(false) : undefined}
          redo={future.current.length ? () => history(true) : undefined}
        />
      )}
      {error && (
        <div className="error panel" role="alert">
          {error}
          <button className="btn" onClick={() => (data ? setRetry(retry + 1) : location.reload())}>
            Повторить
          </button>
        </div>
      )}
    </>
  )
}

const tools = {
  cursor: [MousePointer2, 'Выбрать и переместить'],
  hand: [Hand, 'Двигать доску'],
  pin: [Pin, 'Прикрепить булавку'],
  thread: [Spline, 'Протянуть нить'],
} as const
const threadColors = {
  red: pinColors.red,
  white: pinColors.white,
  yellow: pinColors.yellow,
  blue: pinColors.blue,
  green: pinColors.green,
}
type DeskProps = { saved: boolean; data: Library; change: Change; undo?: () => void; redo?: () => void }
function Desk({ saved, data, change, undo, redo }: DeskProps) {
  const b = data.boards.find((b) => b.id === data.active)!
  const viewport = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null)
  const [size, resize] = useState({ w: innerWidth, h: innerHeight - (innerWidth < 740 ? 110 : 76) })
  const [zoom, setZoom] = useState(1)
  const [back, flipTo] = useState<string>()
  const [fresh, setFresh] = useState('')
  const [modal, open] = useState<'settings' | 'stickers' | 'film'>()
  const [tool, choose] = useState<Tool>('cursor')
  const [palette, pick] = useState(false)
  const pan = useRef<{ x: number; y: number; id: number } | null>(null)
  const small = size.w < 740
  const free = b.layout === 'chaos'
  const base = free
    ? small
      ? size.w / 660
      : Math.min(size.w / 1440, Math.max(0.66, size.h / 790))
    : small
      ? Math.min(1, size.w / (b.layout === 'rows' ? 738 : 642))
      : 1
  const scale = base * zoom
  const vw = size.w / scale,
    vh = size.h / scale
  const pad = small ? 22 : 92
  const offset = b.layout === 'rows' ? W / 2 : 0
  const cols = Math.max(1, Math.floor((size.w / base - pad * 2 + 32 - offset) / (W + 32)))
  const left = Math.max(pad, (size.w / base - (cols * (W + 32) - 32 + offset)) / 2)
  // В сетках строим представление заново, не меняя сохранённые координаты.
  const poses: Pose[] = b.posters.map((p, i) => {
    const col = i % cols,
      row = Math.floor(i / cols)
    return free
      ? { x: p.x, y: p.y, angle: p.angle }
      : {
          x: left + col * (W + 32) + (row % 2) * offset,
          y: 54 + row * (H + 36) + (b.layout === 'columns' && col % 2 ? H / 2 : 0),
          angle: 0,
        }
  })
  const right = Math.max(0, ...poses.map((p) => p.x + W + 30), ...b.notes.map((n) => n.x + N + 25))
  const bottom = Math.max(
    0,
    ...poses.map((p) => p.y + H + (free ? 34 : 135)),
    ...b.notes.map((n) => n.y + N + 34),
  )
  const dx = Math.max(0, (vw - Math.max(right, small ? 660 : 1440)) / 2) * (free ? 1 : 0)
  const dy = free ? Math.max(0, (vh - Math.max(bottom, small ? 1240 : 790)) / 2) : 0
  const width = Math.max(vw, right),
    height = Math.max(vh, bottom)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      resize({ w: e.contentRect.width, h: e.contentRect.height }),
    )
    observer.observe(viewport.current!)
    return () => observer.disconnect()
  }, [])
  const edit: Edit = (patch) =>
    change({ ...data, boards: data.boards.map((v) => (v === b ? { ...v, ...patch } : v)) })
  const strings = useStrings({ b, edit, tool, world, scale, back })
  const nextZ = topZ(b)
  function poster(p: Poster, patch: Partial<Poster>) {
    edit({ posters: b.posters.map((v) => (v === p ? { ...p, ...patch } : v)) })
  }
  function note(n: Note, patch: Partial<Note>) {
    edit({ notes: b.notes.map((v) => (v === n ? { ...n, ...patch } : v)) })
  }
  function center(w: number, h: number) {
    const el = viewport.current!
    return {
      x: Math.max(20, (el.scrollLeft + size.w / 2) / scale - w / 2 - dx),
      y: Math.max(20, (el.scrollTop + size.h / 2) / scale - h / 2 - dy),
    }
  }
  function focus(p: Point, z = zoom) {
    const s = base * z
    setZoom(z)
    requestAnimationFrame(() =>
      viewport.current?.scrollTo({
        left: Math.max(0, p.x * s - size.w / 2),
        top: Math.max(0, p.y * s - size.h / 2),
      }),
    )
  }
  function reset() {
    oldZoom.current = undefined
    flipTo(undefined)
    setZoom(1)
    choose('cursor')
    pick(false)
    viewport.current?.scrollTo(0, 0)
  }
  function add(p: Poster, wish: boolean, src?: string) {
    const images = src ? { ...data.images, [p.image]: src } : data.images
    if (wish) {
      change({ ...data, images, wishlist: [p, ...data.wishlist] })
      return
    }
    const next = place(p, b, center(W, H))
    setFresh(next.id)
    flipTo(undefined)
    choose('cursor')
    pick(false)
    change({
      ...data,
      images,
      boards: data.boards.map((v) => (v === b ? { ...b, posters: [...b.posters, next] } : v)),
      wishlist: data.wishlist.filter((v) => v !== p),
    })
    if (!free)
      requestAnimationFrame(() =>
        viewport.current?.scrollTo({ top: viewport.current.scrollHeight, behavior: 'smooth' }),
      )
  }
  function remove(p: Poster, wish: boolean) {
    const remaining = {
      ...b,
      posters: b.posters.filter((v) => v.id !== p.id),
      wires: withoutPin(
        b,
        p.pins.map((k) => k.id),
      ),
    }
    change({
      ...data,
      boards: data.boards.map((v) => (v === b ? remaining : v)),
      wishlist: wish ? [{ ...p, id: uid(), pins: [] }, ...data.wishlist] : data.wishlist,
    })
    reset()
  }
  const oldZoom = useRef<number | undefined>(undefined)
  function flip(p: Poster, i: number) {
    if (tool === 'hand' || tool === 'thread') return
    if (back === p.id) {
      flipTo(undefined)
      if (oldZoom.current !== undefined) {
        setZoom(oldZoom.current)
        oldZoom.current = undefined
      }
      return
    }
    flipTo(p.id)
    poster(p, { z: nextZ })
    if (scale < 0.92) {
      oldZoom.current ??= zoom
      focus(
        { x: poses[i].x + W / 2, y: poses[i].y + H / 2 },
        Math.min(1.15, size.w / 300, size.h / 450) / base,
      )
    }
  }
  function panStart(e: PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.contains(e.target as Node)) return
    if (!e.isPrimary || e.button !== 0) return
    if (tool !== 'hand' && (e.target as Element).closest('.movable,.wire')) return
    if (tool !== 'hand' && e.pointerType === 'touch') return
    const el = e.currentTarget
    pan.current = { id: e.pointerId, x: el.scrollLeft + e.clientX, y: el.scrollTop + e.clientY }
    el.setPointerCapture(e.pointerId)
  }
  function selectTool(t: Tool) {
    pick((t === 'pin' || t === 'thread') && (t !== tool || !palette))
    choose(t)
    if (t === 'pin' || t === 'thread') {
      flipTo(undefined)
      if (oldZoom.current !== undefined) {
        setZoom(oldZoom.current)
        oldZoom.current = undefined
      }
    }
  }
  function sticker(color: Note['color']) {
    const n = { id: uid(), ...center(N, N), color, html: '', z: nextZ, angle: tilt() }
    edit({ notes: [...b.notes, n] })
    setFresh(n.id)
    open(undefined)
    selectTool('cursor')
  }
  function magnify(step: number) {
    const v = viewport.current!
    focus(
      { x: (v.scrollLeft + size.w / 2) / scale, y: (v.scrollTop + size.h / 2) / scale },
      clamp(Math.round((zoom + step) * 10) / 10, 0.3, 3),
    )
  }
  return (
    <div className="app" data-saved={saved}>
      <header>
        {!saved && (
          <span className="saving" role="status">
            Сохранение…
          </span>
        )}
        <div className="brand">
          <img src="/icon.svg" alt="" />
          Poster<b>Pins</b>
        </div>
        <div className="separator" />
        <BoardSwitcher b={b} data={data} change={change} />
        <LayoutMenu
          layout={b.layout}
          set={(layout) => {
            reset()
            edit({ layout })
          }}
        />
        <div className="separator" />
        <div className="relative">
          <button
            className="btn sticker-btn"
            aria-label="Добавить стикер"
            onClick={() => open(modal === 'stickers' ? undefined : 'stickers')}
          >
            <NoteIcon size={18} />
            <span>Стикер</span>
          </button>
          {modal === 'stickers' && (
            <Popup className="stickers" close={() => open(undefined)}>
              <Palette options={noteColors} select={sticker} />
            </Popup>
          )}
        </div>
        <button className="btn primary" aria-label="Добавить фильм" onClick={() => open('film')}>
          <Plus size={20} />
          <span>Добавить фильм</span>
        </button>
        <button
          className="icon"
          aria-label="Настройки"
          title="Настройки"
          onClick={() => open('settings')}
        >
          <Settings size={22} />
        </button>
      </header>
      <main className={'texture ' + b.wall}>
        <div
          className={'viewport tool-' + tool}
          data-free={free}
          ref={viewport}
          onPointerDownCapture={panStart}
          onPointerMove={(e) => {
            const s = pan.current
            if (s?.id === e.pointerId) e.currentTarget.scrollTo(s.x - e.clientX, s.y - e.clientY)
          }}
          onLostPointerCapture={() => (pan.current = null)}
        >
          <div
            className="stage"
            style={{ width: Math.ceil(width * scale), height: Math.ceil(height * scale) }}
          >
            <div
              className="world"
              ref={world}
              style={{
                width: width - dx,
                height: height - dy,
                transform: `scale(${scale}) translate(${dx}px,${dy}px)`,
              }}
            >
              {b.posters.map((p, i) => (
                <PosterCard
                  key={p.id}
                  b={b}
                  p={p}
                  src={data.images[p.image]}
                  pose={poses[i]}
                  z={p.z}
                  canMove={free && tool === 'cursor'}
                  scale={scale}
                  fresh={fresh === p.id}
                  sync={(pose) => strings.sync(p.id, pose)}
                  move={(pt) => poster(p, pt)}
                  raise={() => {
                    if (p.z < nextZ - 1) poster(p, { z: nextZ })
                  }}
                  back={back === p.id}
                  flip={() => flip(p, i)}
                  update={(patch) => poster(p, patch)}
                  remove={(wish) => remove(p, wish)}
                  pinAt={tool === 'pin' ? (pt) => strings.add(p, pt) : undefined}
                >
                  {strings.heads(p)}
                </PosterCard>
              ))}
              {b.notes.map((n) => (
                <StickyNote
                  key={n.id}
                  note={n}
                  pose={n}
                  z={n.z}
                  scale={scale}
                  canMove={tool === 'cursor'}
                  fresh={fresh === n.id}
                  update={(patch) => note(n, patch)}
                  remove={() => edit({ notes: b.notes.filter((v) => v !== n) })}
                  raise={() => {
                    if (n.z < nextZ - 1) note(n, { z: nextZ })
                  }}
                  move={(pt) => note(n, pt)}
                />
              ))}
              {strings.layer}
            </div>
          </div>
        </div>
        {!b.posters.length && !b.notes.length && (
          <div className="empty">
            <h2>Пока здесь пусто</h2>
            <button className="btn primary" onClick={() => open('film')}>
              <Plus size={18} />
              Добавить первый фильм
            </button>
          </div>
        )}
        <aside className="tools panel" aria-label="Инструменты">
          {(Object.keys(tools) as Tool[]).map((t) => {
            const [Icon, label] = tools[t]
            return (
              <button
                key={t}
                title={label}
                aria-label={label}
                aria-pressed={tool === t}
                className={'icon action-' + t}
                onClick={() => selectTool(t)}
              >
                <Icon size={21} fill={t === 'cursor' ? 'currentColor' : 'none'} />
              </button>
            )
          })}
          <i />
          <button
            className="icon"
            title="Отменить"
            aria-label="Отменить"
            disabled={!undo}
            onClick={undo}
          >
            <Undo2 size={20} />
          </button>
          <button
            className="icon"
            title="Повторить"
            aria-label="Повторить"
            disabled={!redo}
            onClick={redo}
          >
            <Redo2 size={20} />
          </button>
          {palette && (
            <Popup className="tool-colors" close={() => pick(false)}>
              {tool === 'pin' ? (
                <>
                  <p>Булавка на постере</p>
                  <Palette
                    options={pinColors}
                    value={b.pin}
                    select={(pin) => {
                      edit({ pin })
                      pick(false)
                    }}
                  />
                </>
              ) : (
                <>
                  <p>Соедините две булавки</p>
                  <Palette
                    options={threadColors}
                    value={b.thread}
                    select={(thread) => {
                      edit({ thread })
                      pick(false)
                    }}
                  />
                </>
              )}
            </Popup>
          )}
        </aside>
        <div className="zoom panel">
          <button
            className="icon"
            aria-label="Уменьшить масштаб"
            disabled={zoom <= 0.3}
            onClick={() => magnify(-0.1)}
          >
            <Minus size={17} />
          </button>
          <button className="percent" title="Сбросить масштаб" onClick={reset}>
            {Math.round(zoom * 100)}%
          </button>
          <button
            className="icon"
            aria-label="Увеличить масштаб"
            disabled={zoom >= 3}
            onClick={() => magnify(0.1)}
          >
            <Plus size={17} />
          </button>
          <i />
          <button
            className="icon"
            aria-label="Вместить на экран"
            title="Вместить на экран"
            onClick={() => {
              reset()
              const x = Math.max(
                ...poses.map((p) => p.x + W + 35),
                ...b.notes.map((n) => n.x + N + 35),
                1,
              )
              const y = Math.max(
                ...poses.map((p) => p.y + H + 55),
                ...b.notes.map((n) => n.y + N + 55),
                1,
              )
              setZoom(Math.min(1, size.w / x / base, size.h / y / base))
            }}
          >
            <Maximize size={17} />
          </button>
        </div>
        <WishlistStack
          data={data}
          add={add}
          remove={(p) => change({ ...data, wishlist: data.wishlist.filter((v) => v !== p) })}
        />
      </main>
      {modal === 'settings' && (
        <SettingsModal
          b={b}
          edit={edit}
          data={data}
          replace={(v) => {
            reset()
            change(v)
          }}
          close={() => open(undefined)}
        />
      )}
      {modal === 'film' && <AddFilm add={add} close={() => open(undefined)} />}
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && !isTauri() && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register('./sw.js')
