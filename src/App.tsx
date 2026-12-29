import { useEffect, useLayoutEffect, useRef, useState } from 'react'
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
import { Palette, SettingsModal, TensionMenu } from './SettingsModal'
import { WishlistStack, AddFilm } from './WishlistStack'
import { PosterCard } from './PosterCard'
import { StickyNote } from './StickyNote'
import { useStrings, type Tool } from './StringsLayer'
import { clamp, W, H, N, noteColors, pinColors, threadColors, type Pose, type Point } from './themes'
import { useCamera, LIMIT, type Frame } from './useCamera'
import { gridFor, previewIndex, type Insertion } from './grid'
import './styles.css'

function App() {
  const [data, setData] = useState<Library>()
  // Тема применяется и к панелям, которые через портал вынесены за пределы доски.
  useLayoutEffect(() => {
    const theme = data?.theme ?? 'dark'
    document.documentElement.dataset.theme = theme
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', theme === 'light' ? '#fcfbf8' : '#181819')
  }, [data?.theme])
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
type DeskProps = { saved: boolean; data: Library; change: Change; undo?: () => void; redo?: () => void }
function Desk({ saved, data, change, undo, redo }: DeskProps) {
  const b = data.boards.find((b) => b.id === data.active)!
  const [size, resize] = useState({ w: innerWidth, h: innerHeight - (innerWidth < 740 ? 110 : 76) })

  const [back, flipTo] = useState<string>()
  const focusNew = useRef<string | null>(null)
  const [fresh, setFresh] = useState('')
  const [modal, open] = useState<'settings' | 'stickers' | 'film'>()
  const [tool, choose] = useState<Tool>('cursor')
  const [palette, pick] = useState(false)
  const small = size.w < 740
  const free = b.layout === 'chaos'
  const grid = gridFor(b, size.w)
  const base = free
    ? small
      ? size.w / 660
      : Math.min(size.w / 1440, Math.max(0.66, size.h / 790))
    : grid.scale
  const camera = useCamera(b.id, b.layout, size, base, tool === 'hand', grid.center)
  const { viewport, world, zoom } = camera
  const scale = base * zoom
  const [insertion, showInsertion] = useState<Insertion | null>(null)
  // Во время перетаскивания сдвигаем соседей, сохраняя исходные координаты «Хаоса».
  const poses: Pose[] = b.posters.map((p, i) => {
    if (!free) return grid.cell(previewIndex(i, insertion))
    const angle = b.tiltMode === 'manual' ? (p.manualAngle ?? p.angle) : p.angle
    const straight = b.tiltMode === 'straight' || (b.tiltMode === 'manual' && back === p.id)
    return { x: p.x, y: p.y, angle: straight ? 0 : angle }
  })
  function preview(from: number, point: Point | null) {
    if (!point) return showInsertion(null)
    const to = grid.nearest(point)
    showInsertion((prev) => (prev?.from === from && prev.to === to ? prev : { from, to }))
  }
  function reorder(from: number, point: Point) {
    const to = grid.nearest(point)
    if (from === to) return
    const posters = [...b.posters]
    const [moved] = posters.splice(from, 1)
    posters.splice(to, 0, moved)
    edit({ posters })
  }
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
    const c = camera.view.current
    return { x: clamp(c.x - w / 2, -LIMIT, LIMIT), y: clamp(c.y - h / 2, -LIMIT, LIMIT) }
  }
  const oldZoom = useRef<Frame | undefined>(undefined)
  function closeBack() {
    flipTo(undefined)
    if (oldZoom.current) camera.draw(oldZoom.current)
    oldZoom.current = undefined
  }
  function reset() {
    oldZoom.current = undefined
    flipTo(undefined)
    choose('cursor')
    pick(false)
    camera.draw(camera.home)
  }
  function fit() {
    const boxes = [
      ...poses.map((p) => {
        const radians = (p.angle * Math.PI) / 180
        const c = Math.abs(Math.cos(radians)),
          s = Math.abs(Math.sin(radians))
        const w = W * c + H * s,
          h = H * c + W * s
        return { x: p.x + (W - w) / 2, y: p.y + (H - h) / 2, w, h }
      }),
      ...b.notes.map((n) => ({ ...n, w: N, h: N })),
    ]
    if (!boxes.length) {
      reset()
      return
    }
    const left = Math.min(...boxes.map((p) => p.x)),
      right = Math.max(...boxes.map((p) => p.x + p.w))
    const top = Math.min(...boxes.map((p) => p.y)),
      bottom = Math.max(...boxes.map((p) => p.y + p.h))
    const margin = small ? 28 : 180,
      footer = small ? 140 : 70
    const zoom = Math.min(
      1,
      (size.w - margin) / (right - left + 48) / base,
      Math.max(100, size.h - footer) / (bottom - top + 55) / base,
    )
    oldZoom.current = undefined
    flipTo(undefined)
    camera.draw({
      x: (left + right) / 2,
      y: (top + bottom) / 2 + (small ? 54 : 14) / (zoom * base),
      zoom,
    })
  }
  function add(p: Poster, wish: boolean, src?: string) {
    const images = src ? { ...data.images, [p.image]: src } : data.images
    if (wish) {
      change({ ...data, images, wishlist: [p, ...data.wishlist] })
      return
    }
    const next = place(p, b, center(W, H))
    setFresh(next.id)
    oldZoom.current = undefined
    flipTo(undefined)
    choose('cursor')
    pick(false)
    change({
      ...data,
      images,
      boards: data.boards.map((v) => (v === b ? { ...b, posters: [...b.posters, next] } : v)),
      wishlist: data.wishlist.filter((v) => v !== p),
    })
    if (!free) focusNew.current = next.id
  }
  useLayoutEffect(() => {
    if (!focusNew.current) return
    const i = b.posters.findIndex((p) => p.id === focusNew.current)
    focusNew.current = null
    if (i < 0 || free) return
    const { x, y } = grid.cell(i)
    const view = camera.view.current
    const unit = base * view.zoom
    const availableHeight = size.h - (small ? 130 : 50)
    const inView = Math.abs(y + H / 2 - view.y) + H / 2 <= availableHeight / unit / 2
    camera.draw({
      x: view.zoom <= 1 ? grid.center : x + W / 2,
      y: inView ? view.y : y + H / 2 + (small ? 54 : 0) / unit,
      zoom: view.zoom,
    })
  }, [b.posters])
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
    closeBack()
  }
  function flip(p: Poster, i: number) {
    if (tool === 'hand' || tool === 'thread') return
    if (back === p.id) {
      closeBack()
      return
    }
    flipTo(p.id)
    poster(p, { z: nextZ })
    if (scale < 0.92 || scale * H > size.h - 35) {
      oldZoom.current ??= camera.view.current
      camera.draw({
        x: poses[i].x + W / 2,
        y: poses[i].y + H / 2,
        zoom: Math.min(1.15, size.w / 300, size.h / 450) / base,
      })
    }
  }
  function selectTool(t: Tool) {
    pick((t === 'pin' || t === 'thread') && (t !== tool || !palette))
    choose(t)
    if (t === 'pin' || t === 'thread') closeBack()
  }
  function sticker(color: Note['color']) {
    const n = { id: uid(), ...center(N, N), color, html: '', z: nextZ, angle: tilt() }
    edit({ notes: [...b.notes, n] })
    setFresh(n.id)
    open(undefined)
    selectTool('cursor')
  }
  function magnify(step: number) {
    const z = zoom < 0.16 ? zoom * (step < 0 ? 0.65 : 1.55) : Math.round((zoom + step) * 10) / 10
    camera.draw({ ...camera.view.current, zoom: clamp(z, 0.0001, 6) })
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
          board={b}
          set={(patch) => {
            closeBack()
            selectTool('cursor')
            edit(patch)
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
      <main
        className={'texture ' + (b.background ? 'custom-wall ' + b.backgroundMode : b.wall)}
        style={
          b.background
            ? {
                backgroundImage:
                  'linear-gradient(rgb(0 0 0 / ' +
                  b.shade +
                  '%),rgb(0 0 0 / ' +
                  b.shade +
                  '%)),url("' +
                  data.images[b.background] +
                  '")',
              }
            : undefined
        }
      >
        <div className={'viewport tool-' + tool} ref={viewport} {...camera.events}>
          <div className="world" ref={world}>
            {!free && insertion && (
              <div
                className="grid-target"
                style={{
                  left: grid.cell(insertion.to).x,
                  top: grid.cell(insertion.to).y,
                  width: W,
                  height: H,
                }}
              />
            )}
            {b.posters.map((p, i) => (
              <PosterCard
                key={p.id}
                b={b}
                p={p}
                src={data.images[p.image]}
                pose={poses[i]}
                z={p.z}
                rotateTo={
                  free && b.tiltMode === 'manual' && tool === 'cursor' && back !== p.id
                    ? (manualAngle) => poster(p, { manualAngle, z: nextZ })
                    : undefined
                }
                canMove={tool === 'cursor'}
                preview={free ? undefined : (point) => preview(i, point)}
                scale={scale}
                camera={camera}
                fresh={fresh === p.id}
                sync={(pose) => strings.sync(p.id, pose)}
                move={(pt) => (free ? poster(p, pt) : reorder(i, pt))}
                raise={() => {
                  if (free && p.z < nextZ - 1) poster(p, { z: nextZ })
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
                camera={camera}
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
                  <TensionMenu value={b.sag} select={(sag) => edit({ sag })} />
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
            disabled={zoom <= 0.0001}
            onClick={() => magnify(-0.1)}
          >
            <Minus size={17} />
          </button>
          <button className="percent" title="Сбросить масштаб" onClick={reset}>
            {zoom < 0.01 ? '<1' : Math.round(zoom * 100)}%
          </button>
          <button
            className="icon"
            aria-label="Увеличить масштаб"
            disabled={zoom >= 6}
            onClick={() => magnify(0.1)}
          >
            <Plus size={17} />
          </button>
          <i />
          <button
            className="icon"
            aria-label="Вместить на экран"
            title="Вместить на экран"
            onClick={fit}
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
          change={change}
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
if (
  location.protocol !== 'file:' &&
  import.meta.env.PROD &&
  !isTauri() &&
  !Capacitor.isNativePlatform() &&
  'serviceWorker' in navigator
)
  void navigator.serviceWorker.register('./sw.js')
