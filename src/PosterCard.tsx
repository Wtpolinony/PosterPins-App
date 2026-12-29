import { useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { motion, useMotionValue, animate } from 'framer-motion'
import { ArrowLeft, Bookmark, Minus, Plus, Star, Trash2 } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Confirm } from './BoardSwitcher'
import { RichTextEditor } from './RichTextEditor'
import { W, H, clamp, fields, type Point, type Pose } from './themes'
import { LIMIT, type useCamera } from './useCamera'
import { type Poster, type Board } from './db'

export type MotionProps = {
  pose: Pose
  z: number
  scale: number
  camera: Pick<ReturnType<typeof useCamera>, 'at' | 'edge'>
  canMove: boolean
  raise: () => void
  move: (pt: Point) => void
  sync?: (pose: Pose) => void
  fresh?: boolean
}
type Moving = MotionProps & {
  children: ReactNode
  className: string
  tap?: (p: Point) => void
  label: string
}

// Единый жест для мыши и касания. Измеряем порог в экранных пикселях, а координаты — в системе доски.
export function Movable({
  pose,
  z,
  canMove,
  scale,
  camera,
  raise,
  move,
  tap,
  children,
  sync,
  fresh,
  className,
  label,
}: Moving) {
  const origin = useRef(fresh ? { x: pose.x + 230 / scale, y: pose.y + 300 / scale } : pose)
  const x = useMotionValue(origin.current.x),
    y = useMotionValue(origin.current.y),
    angle = useMotionValue(pose.angle)
  const start = useRef<{
    pointer: number
    cx: number
    cy: number
    x: number
    y: number
    drag: boolean
    pt: Point
  } | null>(null)
  const [dragging, setDragging] = useState(false)
  const syncRef = useRef(sync)
  syncRef.current = sync
  const resting = () => [
    animate(x, pose.x, spring),
    animate(y, pose.y, spring),
    animate(angle, pose.angle, spring),
  ]
  useLayoutEffect(() => {
    const anims = resting()
    return () => anims.forEach((a) => a.stop())
  }, [pose.x, pose.y, pose.angle])
  useLayoutEffect(() => {
    const push = () => syncRef.current?.({ x: x.get(), y: y.get(), angle: angle.get() })
    push()
    const off = [x.on('change', push), y.on('change', push), angle.on('change', push)]
    return () => off.forEach((f) => f())
  }, [x, y, angle])
  function down(e: PointerEvent<HTMLDivElement>) {
    if (
      e.button !== 0 ||
      !e.isPrimary ||
      (e.target as HTMLElement).closest('button,input,select,.editor') ||
      (!tap && !canMove)
    )
      return
    e.currentTarget.setPointerCapture(e.pointerId)
    const pt = { x: e.clientX, y: e.clientY },
      local = camera.at(pt)
    start.current = {
      pt,
      pointer: e.pointerId,
      cx: e.clientX,
      cy: e.clientY,
      x: x.get() - local.x,
      y: y.get() - local.y,
      drag: false,
    }
  }
  function follow() {
    const s = start.current
    if (!s?.drag) return
    const pt = camera.at(s.pt)
    x.set(s.x + pt.x)
    y.set(s.y + pt.y)
  }
  useLayoutEffect(() => {
    if (!dragging) return
    let frame = 0,
      last = performance.now()
    const tick = (time: number) => {
      const s = start.current
      if (!s?.drag) return
      camera.edge(s.pt, clamp(time - last, 0, 35))
      last = time
      follow()
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [dragging])
  function drag(e: PointerEvent<HTMLDivElement>) {
    const s = start.current
    if (!s || s.pointer !== e.pointerId) return
    const dx = e.clientX - s.cx,
      dy = e.clientY - s.cy
    if (!s.drag && Math.hypot(dx, dy) > 5) {
      s.drag = true
      if (canMove) {
        raise()
        setDragging(true)
        x.stop()
        y.stop()
      }
    }
    if (canMove && s.drag) {
      s.pt = { x: e.clientX, y: e.clientY }
      follow()
    }
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const s = start.current
    if (!s || s.pointer !== e.pointerId) return
    start.current = null
    setDragging(false)
    if (!s.drag) {
      tap?.({ x: e.clientX, y: e.clientY })
      return
    }
    if (canMove) {
      const point = { x: clamp(x.get(), -LIMIT, LIMIT), y: clamp(y.get(), -LIMIT, LIMIT) }
      move(point)
      animate(x, point.x, spring)
      animate(y, point.y, spring)
    }
  }
  return (
    <motion.div
      className={'movable ' + className}
      style={{ x, y, rotate: angle, zIndex: z }}
      initial={fresh ? { opacity: 0, scale: 0.32 } : false}
      animate={{ opacity: 1, scale: dragging && !sync ? 1.045 : 1 }}
      transition={spring}
      data-drag={dragging}
      aria-label={label}
      onPointerDown={down}
      onPointerMove={drag}
      onPointerUp={up}
      onLostPointerCapture={(e) => {
        if (start.current?.pointer === e.pointerId) {
          start.current = null
          setDragging(false)
          resting()
        }
      }}
      onPointerCancel={() => {
        start.current = null
        setDragging(false)
        resting()
      }}
    >
      {children}
    </motion.div>
  )
}
const spring = { type: 'spring' as const, stiffness: 300, damping: 29, mass: 0.8 }

function Rating({
  value,
  format,
  change,
}: {
  value: number
  format: Board['format']
  change: (n: number) => void
}) {
  if (format === 'stamp')
    return (
      <div className="stamp">
        <button aria-label="Снизить оценку" onClick={() => change(Math.max(0, value - 1))}>
          <Minus size={16} />
        </button>
        <strong>{value || '–'} / 10</strong>
        <button aria-label="Повысить оценку" onClick={() => change(Math.min(10, value + 1))}>
          <Plus size={16} />
        </button>
      </div>
    )
  const count = format === 'ten' ? 10 : 5
  const score = (value * count) / 10
  return (
    <div className="stars" aria-label="Оценка">
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          title={String(i + 1)}
          aria-label={'Оценка ' + (i + 1)}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            const v =
              ((i + (format === 'half' && e.detail && e.clientX < r.left + r.width / 2 ? 0.5 : 1)) *
                10) /
              count
            change(value === v ? 0 : v)
          }}
        >
          <Star strokeWidth={1.6} />
          <span
            style={{
              width: clamp((format === 'five' ? Math.round(score) : score) - i, 0, 1) * 100 + '%',
            }}
          >
            <Star fill="currentColor" />
          </span>
        </button>
      ))}
    </div>
  )
}

type Props = MotionProps & {
  p: Poster
  b: Board
  src: string
  back: boolean
  flip: () => void
  update: (patch: Partial<Poster>) => void
  remove: (wish: boolean) => void
  children?: ReactNode
  pinAt?: (point: Point) => void
}
export function PosterCard({
  p,
  b,
  src,
  back,
  flip,
  update,
  remove,
  children,
  pinAt,
  ...movement
}: Props) {
  const [confirm, ask] = useState(false)
  return (
    <Movable {...movement} label={p.title} className="poster" tap={back ? undefined : (pinAt ?? flip)}>
      {/* Перемещение остаётся во внешнем слое, иначе поворот на 180° инвертирует ось X. */}
      <div style={{ perspective: 1000, width: W, height: H }}>
        <motion.div
          className="rotor"
          initial={false}
          animate={{ rotateY: back ? 180 : 0 }}
          transition={{ type: 'spring', stiffness: 160, damping: 22 }}
        >
          <div className="face front" inert={back} aria-hidden={back}>
            {!p.pins.length && b.layout === 'chaos' && (
              <i className={'tape ' + (p.angle < 0 ? 'tilted' : '')} />
            )}
            <img src={src} alt={p.title} draggable={false} />
            <button className="flip-key" aria-label={'Перевернуть · ' + p.title} onClick={flip} />
            {children}
          </div>
          <div className={'face back ' + b.paper} inert={!back} aria-hidden={!back}>
            <div className="flex items-center gap-1">
              <button title="Вернуть постер" onClick={flip}>
                <ArrowLeft size={17} />
              </button>
              <input
                aria-label="Название фильма"
                className="film-title"
                placeholder="Название фильма"
                value={p.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </div>
            <div className="details">
              {(['year', 'first', 'again'] as const).map(
                (k) =>
                  b.visible[k] && (
                    <label key={k}>
                      {k === 'first' ? 'Первый просмотр' : k === 'again' ? 'Пересмотр' : 'Год выхода'}
                      <input
                        aria-label={fields[k]}
                        type={k === 'year' ? 'number' : 'date'}
                        min={k === 'year' ? 0 : undefined}
                        max={k === 'year' ? 9999 : undefined}
                        value={p[k]}
                        onChange={(e) => update({ [k]: e.target.value })}
                      />
                    </label>
                  ),
              )}
              {b.visible.views && (
                <div className="views">
                  Просмотры
                  <div>
                    <button
                      aria-label="Уменьшить"
                      disabled={!p.views}
                      onClick={() => update({ views: p.views - 1 })}
                    >
                      <Minus size={14} />
                    </button>
                    {p.views}
                    <button aria-label="Увеличить" onClick={() => update({ views: p.views + 1 })}>
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>
            {b.visible.rating && (
              <Rating value={p.rating} format={b.format} change={(rating) => update({ rating })} />
            )}
            <RichTextEditor html={p.html} onChange={(html) => update({ html })} />
            <div className="back-footer">
              <button title="Убрать обратно в вишлист" onClick={() => remove(true)}>
                <Bookmark size={15} />В вишлист
              </button>
              <button title="Удалить" onClick={() => ask(true)}>
                <Trash2 size={15} />
                Удалить
              </button>
            </div>
          </div>
        </motion.div>
      </div>
      {confirm &&
        createPortal(
          <Confirm title="Удалить фильм?" close={() => ask(false)} ok={() => remove(false)}>
            «{p.title}», заметки и связанные нити будут удалены с этой доски.
          </Confirm>,
          document.body,
        )}
    </Movable>
  )
}
