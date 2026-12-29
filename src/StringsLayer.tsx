import { useEffect, useRef, useState, type RefObject, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Trash2 } from 'lucide-react'
import { clamp, H, W, rotate, pinColors, threadColors, type Pose, type Point } from './themes'
import { uid, withoutPin, type Board, type Edit, type Pin, type Poster } from './db'
import { Palette, TensionMenu } from './SettingsModal'

export type Tool = 'cursor' | 'hand' | 'pin' | 'thread'
type Props = {
  b: Board
  edit: Edit
  tool: Tool
  world: RefObject<HTMLDivElement | null>
  scale: number
  back?: string
}
type Positions = Map<string, Pose>
function location(pin: Pin, pose: Pose) {
  const pt = rotate({ x: W * (pin.x / 100 - 0.5), y: H * (pin.y / 100 - 0.5) }, pose.angle)
  return { x: pose.x + W / 2 + pt.x, y: pose.y + H / 2 + pt.y }
}

export function useStrings({ b, edit, tool, world, scale, back }: Props) {
  const positions = useRef<Positions>(new Map())
  const refresh = useRef<() => void>(() => {})
  const [start, setStart] = useState<string>()
  const [end, setEnd] = useState<Point>()
  const [menu, setMenu] = useState<{ p: Poster; pin: Pin; pt: Point }>()
  const origin = useRef<Point | undefined>(undefined)
  const local = (pt: Point) => {
    const rect = world.current!.getBoundingClientRect()
    return { x: (pt.x - rect.x) / scale, y: (pt.y - rect.y) / scale }
  }
  function cancel() {
    setStart(undefined)
    setEnd(undefined)
    origin.current = undefined
  }
  useEffect(() => {
    cancel()
    setMenu(undefined)
  }, [tool, b.id, back])
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        cancel()
        setMenu(undefined)
      }
    }
    function close(e: Event) {
      if (!(e.target as Element).closest('.pin-menu')) setMenu(undefined)
      if (!(e.target as Element).closest('[data-pin],.tools')) cancel()
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', close, true)
    document.addEventListener('wheel', close, true)
    return () => {
      document.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', close, true)
      document.removeEventListener('wheel', close, true)
    }
  }, [])
  function pins(p: Poster, list: Pin[]) {
    edit({ posters: b.posters.map((v) => (v.id === p.id ? { ...v, pins: list } : v)) })
  }
  function connect(from: string, to: string) {
    if (from !== to) {
      const existing = b.wires.filter(
        (w) => !((w.from === from && w.to === to) || (w.from === to && w.to === from)),
      )
      edit({ wires: [...existing, { id: uid(), from, to, color: b.thread }] })
    }
    cancel()
  }
  function pinDown(e: PointerEvent, pin: Pin) {
    if (!e.isPrimary || e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    origin.current = { x: e.clientX, y: e.clientY }
    if (!start) setStart(pin.id)
  }
  function pinMove(e: PointerEvent) {
    const o = origin.current
    if (!o || !start || !e.isPrimary) return
    if (Math.hypot(e.clientX - o.x, e.clientY - o.y) > 4) setEnd(local({ x: e.clientX, y: e.clientY }))
  }
  function pinUp(e: PointerEvent, p: Poster, pin: Pin) {
    if (!origin.current || !start) return
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-pin]')
      ?.dataset.pin
    origin.current = undefined
    if (target && target !== start) {
      connect(start, target)
      return
    }
    if (!end && tool === 'thread') return
    if (!end) setMenu({ p, pin, pt: { x: e.clientX, y: e.clientY } })
    cancel()
  }
  return {
    sync: (id: string, pose: Pose) => {
      positions.current.set(id, pose)
      refresh.current()
    },
    add: (p: Poster, pt: Point) => {
      const pose = positions.current.get(p.id) ?? p
      const pos = local(pt)
      const offset = rotate({ x: pos.x - pose.x - W / 2, y: pos.y - pose.y - H / 2 }, -pose.angle)
      pins(p, [
        ...p.pins,
        {
          id: uid(),
          color: b.pin,
          x: clamp(50 + (offset.x * 100) / W, 0, 100),
          y: clamp(50 + (offset.y * 100) / H, 0, 100),
        },
      ])
    },
    heads: (p: Poster) =>
      p.pins.map((pin) => (
        <button
          key={pin.id}
          data-pin={pin.id}
          aria-label="Булавка"
          className={'pin ' + (start === pin.id ? 'chosen' : '')}
          style={{ left: pin.x + '%', top: pin.y + '%', color: pinColors[pin.color] }}
          onPointerDown={(e) => pinDown(e, pin)}
          onPointerMove={pinMove}
          onPointerCancel={cancel}
          onLostPointerCapture={() => {
            if (origin.current) cancel()
          }}
          onPointerUp={(e) => pinUp(e, p, pin)}
        />
      )),
    layer: (
      <>
        <StringsLayer
          b={b}
          edit={edit}
          positions={positions.current}
          refresh={refresh}
          start={start}
          end={end}
          back={back}
          tool={tool}
          scale={scale}
        />
        {menu &&
          createPortal(
            <div
              className="pin-menu panel"
              style={{
                left: clamp(menu.pt.x - 125, 8, innerWidth - 260),
                top: Math.min(innerHeight - 105, menu.pt.y + 14),
              }}
            >
              <Palette
                options={pinColors}
                value={menu.pin.color}
                select={(color) => {
                  pins(
                    menu.p,
                    menu.p.pins.map((v) => (v === menu.pin ? { ...v, color } : v)),
                  )
                  setMenu(undefined)
                }}
              />
              <button
                className="delete flex items-center gap-2 p-2"
                onClick={() => {
                  edit({
                    posters: b.posters.map((v) =>
                      v.id === menu.p.id
                        ? { ...v, pins: v.pins.filter((k) => k.id !== menu.pin.id) }
                        : v,
                    ),
                    wires: withoutPin(b, [menu.pin.id]),
                  })
                  setMenu(undefined)
                }}
              >
                <Trash2 size={15} />
                Снять булавку
              </button>
            </div>,
            document.body,
          )}
      </>
    ),
  }
}

function StringsLayer({
  b,
  edit,
  positions,
  refresh,
  start,
  end,
  back,
  tool,
  scale,
}: Pick<Props, 'scale' | 'b' | 'edit' | 'back' | 'tool'> & {
  positions: Positions
  refresh: RefObject<() => void>
  start?: string
  end?: Point
}) {
  const [, redraw] = useState(0)

  const [menu, show] = useState<{ id: string; x: number; y: number }>()
  const selected = b.wires.find((w) => w.id === menu?.id)
  function change(patch: Partial<Board['wires'][number]>) {
    edit({ wires: b.wires.map((w) => (w === selected ? { ...w, ...patch } : w)) })
  }
  useEffect(() => {
    if (!menu) return
    function close(e: Event) {
      if (!(e.target as Element).closest?.('.wire-menu')) show(undefined)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') show(undefined)
    }
    document.addEventListener('pointerdown', close, true)
    document.addEventListener('wheel', close, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close, true)
      document.removeEventListener('wheel', close, true)
      document.removeEventListener('keydown', escape)
    }
  }, [menu])

  // При движении пересчитывается только слой нитей. Положение читается из MotionValue, включая кадры пружины.
  refresh.current = () => {
    if (b.wires.length || start) redraw((i) => i + 1)
  }
  const points = new Map<string, Point>()
  for (const p of b.posters)
    if (p.id !== back)
      for (const pin of p.pins) points.set(pin.id, location(pin, positions.get(p.id) ?? p))
  function thread(
    id: string,
    a: Point | undefined,
    d: Point | undefined,
    color: Board['thread'],
    sagType: Board['sag'],
    preview = false,
  ) {
    if (!a || !d) return null
    const dx = d.x - a.x,
      dy = d.y - a.y,
      len = Math.hypot(dx, dy)
    const sag = Math.min(110, len * 0.24) * { straight: 0, light: 0.45, normal: 1, deep: 2.2 }[sagType]
    const cx = a.x + dx / 2,
      cy = a.y + dy / 2 + sag
    const margin = Math.min(0.22, 7 / Math.max(1, len))
    const gap = Math.min(32, 1500 / Math.max(1, len))
    const path = `M ${a.x + dx * margin} ${a.y + dy * margin} ${sag ? 'Q ' + cx + ' ' + cy : 'L'} ${d.x - dx * margin} ${d.y - dy * margin}`
    return (
      <g key={id} className={preview ? 'preview' : menu?.id === id ? 'wire shown' : 'wire'}>
        <path
          d={path}
          transform="translate(1 4)"
          stroke="#12080566"
          strokeWidth="4"
          style={{ filter: 'blur(1.7px)' }}
        />
        <path d={path} stroke="#180e0c80" strokeWidth="4.3" />
        <path d={path} stroke={pinColors[color]} strokeWidth="3.3" />
        <path d={path} stroke="#ffffff52" strokeWidth=".8" strokeDasharray="1 3" />
        {!preview && (
          <>
            <path
              className="hit"
              pathLength={100}
              strokeDasharray={`0 ${gap} ${100 - 2 * gap} ${gap}`}
              d={path}
              stroke="transparent"
              strokeWidth={Math.max(14, 18 / scale)}
              role="button"
              aria-label="Изменить нить"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation()
                show({ id, x: e.clientX, y: e.clientY })
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  const r = e.currentTarget.getBoundingClientRect()
                  show({ id, x: r.x + r.width / 2, y: r.y + r.height / 2 })
                }
              }}
            />
            <g
              transform={`translate(${cx} ${cy - sag / 2}) scale(${1 / scale}) translate(0 -25)`}
              className="snip"
              role="button"
              aria-label="Удалить нить"
              onClick={() => edit({ wires: b.wires.filter((w) => w.id !== id) })}
            >
              <rect x="-14" y="0" width="28" height="19" fill="transparent" />
              <circle r="13" fill="#242424" stroke="#fff9" />
              <path d="M-5-5L5 5M5-5L-5 5" stroke="white" strokeWidth="2" />
            </g>
          </>
        )}
      </g>
    )
  }
  return (
    <>
      <svg className={'strings mode-' + tool} fill="none" width="100%" height="100%">
        {b.wires.map((w) => thread(w.id, points.get(w.from), points.get(w.to), w.color, w.sag ?? b.sag))}
        {start && end && thread('preview', points.get(start), end, b.thread, b.sag, true)}
      </svg>
      {menu &&
        selected &&
        createPortal(
          <div
            className="wire-menu panel"
            role="dialog"
            aria-label="Изменить нить"
            style={{
              left: clamp(menu.x - 125, 8, innerWidth - 258),
              top: clamp(menu.y + 12, 8, innerHeight - 207),
            }}
          >
            <h3>Цвет нити</h3>
            <Palette
              options={threadColors}
              value={selected.color}
              select={(color) => change({ color })}
            />
            <TensionMenu
              value={selected.sag ?? b.sag}
              select={(sag) => change({ sag: sag === b.sag ? undefined : sag })}
            />
            <button
              className="delete flex items-center gap-2 py-1"
              onClick={() => {
                edit({ wires: b.wires.filter((w) => w !== selected) })
                show(undefined)
              }}
            >
              <Trash2 size={16} />
              Удалить нить
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
