import { useLayoutEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { motion, useMotionValue, animate, type MotionValue } from 'framer-motion'
import { ArrowLeft, Bookmark, Minus, Plus, RotateCw, Star, Trash2 } from 'lucide-react'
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
  preview?: (pt: Point | null) => void
  rotateTo?: (degrees: number) => void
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
  preview,
  rotateTo,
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
    if (x.get() === s.x + pt.x && y.get() === s.y + pt.y) return
    x.set(s.x + pt.x)
    y.set(s.y + pt.y)
    preview?.({ x: x.get(), y: y.get() })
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
      preview?.(null)
      move(point)
      if (preview) resting()
      else {
        animate(x, point.x, spring)
        animate(y, point.y, spring)
      }
    }
  }
  return (
    <>
      <motion.div
        className={'movable ' + className}
        style={{ x, y, rotate: angle, zIndex: dragging && preview ? 99999 : z }}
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
            preview?.(null)
            resting()
          }
        }}
        onPointerCancel={() => {
          start.current = null
          setDragging(false)
          preview?.(null)
          resting()
        }}
      >
        {children}
      </motion.div>
      {rotateTo && (
        <motion.div className="rotation-layer" style={{ x, y, rotate: angle, width: W, height: H }}>
          <RotationHandle label={label} angle={angle} scale={scale} save={rotateTo} />
        </motion.div>
      )}
    </>
  )
}
const spring = { type: 'spring' as const, stiffness: 300, damping: 29, mass: 0.8 }

function RotationHandle({
  label,
  angle,
  scale,
  save,
}: {
  label: string
  angle: MotionValue<number>
  scale: number
  save: (degrees: number) => void
}) {
  const turn = useRef<{
    id: number
    center: Point
    start: Point
    initial: number
    moved: boolean
  } | null>(null)
  const [degrees, display] = useState<number>()
  function bearing(pt: Point, center: Point) {
    return (Math.atan2(pt.y - center.y, pt.x - center.x) * 180) / Math.PI
  }
  function cancel() {
    if (!turn.current) return
    animate(angle, turn.current.initial, spring)
    turn.current = null
    display(undefined)
  }
  function finish(value: number) {
    turn.current = null
    display(undefined)
    angle.jump(value)
    save(value)
  }
  return (
    <button
      className="rotate-handle"
      aria-label={'Повернуть · ' + label}
      title="Тяните для поворота, нажмите для выравнивания"
      style={{ transform: 'translate(-50%, -50%) scale(' + clamp(1 / scale, 0.65, 2) + ')' }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.stopPropagation()
        const rect = e.currentTarget.parentElement!.getBoundingClientRect()
        const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        const start = { x: e.clientX, y: e.clientY }
        e.currentTarget.setPointerCapture(e.pointerId)
        angle.stop()
        turn.current = { id: e.pointerId, center, start, initial: angle.get(), moved: false }
        display(Math.round(angle.get()))
      }}
      onPointerMove={(e) => {
        const t = turn.current
        if (!t || t.id !== e.pointerId) return
        if (!t.moved && Math.hypot(e.clientX - t.start.x, e.clientY - t.start.y) < 4) return
        t.moved = true
        const next =
          t.initial + bearing({ x: e.clientX, y: e.clientY }, t.center) - bearing(t.start, t.center)
        const value = ((Math.round(next) + 540) % 360) - 180
        angle.set(value)
        display(value)
      }}
      onPointerUp={(e) => {
        if (turn.current?.id === e.pointerId) finish(turn.current.moved ? angle.get() : 0)
      }}
      onLostPointerCapture={cancel}
      onPointerCancel={cancel}
      onClick={(e) => {
        if (e.detail === 0) finish(0)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        const delta = (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1)
        finish(((Math.round(angle.get()) + delta + 540) % 360) - 180)
      }}
    >
      <RotateCw size={17} />
      {degrees !== undefined && <span>{degrees}°</span>}
    </button>
  )
}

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
