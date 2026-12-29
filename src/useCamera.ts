import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointer } from 'react'
import { get, set } from 'idb-keyval'
import { clamp, type Point } from './themes'
import type { Board } from './db'

export type Frame = Point & { zoom: number }
type Bounds = { w: number; h: number }
type Gesture = Event & { scale: number; clientX: number; clientY: number }
export const LIMIT = 1_000_000

// Центр камеры хранится в координатах стены. Размер DOM-элементов не зависит от дальности перемещения.
export function useCamera(
  id: string,
  layout: Board['layout'],
  size: Bounds,
  base: number,
  hand: boolean,
) {
  const viewport = useRef<HTMLDivElement>(null),
    world = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const small = size.w < 740
  const home: Frame = {
    zoom: 1,
    x: layout === 'chaos' ? Math.min(size.w / base, small ? 660 : 1440) / 2 : size.w / base / 2,
    y: layout === 'chaos' ? Math.min(size.h / base, small ? 1240 : 790) / 2 : size.h / base / 2,
  }
  const view = useRef<Frame>(home)
  const key = 'view:' + id + ':' + layout
  const modified = useRef(false)
  const timer = useRef<number>(0)
  const metrics = useRef({ size, base })
  metrics.current = { size, base }
  function draw(next: Frame, persist = true) {
    const { size, base } = metrics.current
    const frame = {
      x: clamp(next.x, -LIMIT, LIMIT),
      y: clamp(next.y, -LIMIT, LIMIT),
      zoom: clamp(next.zoom, 0.0001, 6),
    }
    const scale = frame.zoom * base
    const left = size.w / 2 - frame.x * scale,
      top = size.h / 2 - frame.y * scale
    const el = world.current
    if (!el) return
    el.style.transform = `translate3d(${left}px,${top}px,0) scale(${scale})`
    const wall = viewport.current!.parentElement!
    wall.style.setProperty('--wall-x', left + 'px')
    wall.style.setProperty('--wall-y', top + 'px')
    wall.style.setProperty('--wall-scale', String(scale))
    if (document.activeElement?.classList.contains('editor'))
      document.activeElement.dispatchEvent(new Event('cameramove'))
    if (frame.zoom !== view.current.zoom) setZoom(frame.zoom)
    view.current = frame
    if (persist) {
      modified.current = true
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => storeFrame(key), 160)
    }
  }
  function storeFrame(k: string) {
    if (modified.current) void set(k, view.current).catch(() => {})
  }
  useLayoutEffect(() => {
    let active = true
    modified.current = false
    draw(home, false)
    // Положение камеры относится к этому устройству и не засоряет историю правок доски.
    get<Frame>(key)
      .then((frame) => {
        if (
          active &&
          !modified.current &&
          frame &&
          [frame.x, frame.y, frame.zoom].every(Number.isFinite)
        ) {
          modified.current = true
          draw(frame, false)
        }
      })
      .catch(() => {})
    const save = () => storeFrame(key)
    window.addEventListener('pagehide', save)
    return () => {
      active = false
      clearTimeout(timer.current)
      save()
      window.removeEventListener('pagehide', save)
    }
  }, [key])
  useLayoutEffect(() => {
    draw(modified.current ? view.current : home, false)
  }, [size.w, size.h, base])

  function shift(x: number, y: number) {
    const prev = view.current,
      s = prev.zoom * metrics.current.base
    draw({ ...prev, x: prev.x - x / s, y: prev.y - y / s })
  }
  function at(pt: Point) {
    const rect = viewport.current!.getBoundingClientRect(),
      v = view.current,
      s = v.zoom * metrics.current.base
    return {
      x: v.x + (pt.x - rect.left - rect.width / 2) / s,
      y: v.y + (pt.y - rect.top - rect.height / 2) / s,
    }
  }
  // При масштабировании точка под курсором или между пальцами остаётся на месте.
  function zoomAt(from: Point, to: Point, factor: number) {
    const before = at(from)
    const z = clamp(view.current.zoom * factor, 0.0001, 6)
    const rect = viewport.current!.getBoundingClientRect(),
      s = z * metrics.current.base
    draw({
      x: before.x - (to.x - rect.left - rect.width / 2) / s,
      y: before.y - (to.y - rect.top - rect.height / 2) / s,
      zoom: z,
    })
  }
  const touches = useRef(new Map<number, Point>())
  const panning = useRef(false)
  useEffect(() => {
    const el = viewport.current!
    let safariScale = 0
    function wheel(e: WheelEvent) {
      const nested = (e.target as Element).closest('.editor,select,input')
      if (!e.ctrlKey && !e.metaKey && nested && nested.scrollHeight > nested.clientHeight) return
      e.preventDefault()
      if (safariScale) return
      const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? el.clientHeight : 1
      const p = { x: e.clientX, y: e.clientY }
      if (e.ctrlKey || e.metaKey) zoomAt(p, p, Math.exp(-e.deltaY * unit * 0.009))
      else if (e.shiftKey && !e.deltaX) shift(-e.deltaY * unit, 0)
      else shift(-e.deltaX * unit, -e.deltaY * unit)
    }
    function gesture(event: Event) {
      event.preventDefault()
      const e = event as Gesture
      if (e.type === 'gestureend') {
        safariScale = 0
        return
      }
      if (e.type === 'gesturestart') {
        safariScale = 1
        return
      }
      if (touches.current.size < 2 && safariScale && e.scale > 0) {
        const r = el.getBoundingClientRect()
        const point = { x: e.clientX || r.left + r.width / 2, y: e.clientY || r.top + r.height / 2 }
        zoomAt(point, point, e.scale / safariScale)
        safariScale = e.scale
      }
    }
    const gestures = ['gesturestart', 'gesturechange', 'gestureend']
    el.addEventListener('wheel', wheel, { passive: false })
    gestures.forEach((k) => el.addEventListener(k, gesture, { passive: false }))
    return () => {
      el.removeEventListener('wheel', wheel)
      gestures.forEach((k) => el.removeEventListener(k, gesture))
    }
  }, [key])
  type Pointer = ReactPointer<HTMLDivElement>
  function down(e: Pointer) {
    const node = e.target as HTMLElement
    if (!e.currentTarget.contains(node) || e.button > 1) return
    const points = touches.current
    if (e.pointerType === 'mouse') points.clear()
    if (points.size >= 2) return
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const gridTouch =
      layout !== 'chaos' &&
      e.pointerType === 'touch' &&
      node.closest('.poster') &&
      !node.closest('button,input,select,.editor')
    if (points.size === 2 || hand || e.button === 1 || !node.closest('.movable,.wire,.rotate-handle')) {
      panning.current = true
      for (const id of points.keys()) e.currentTarget.setPointerCapture(id)
      e.stopPropagation()
    } else if (!gridTouch && node.closest('.editor,input,button:not(.pin)')) points.delete(e.pointerId)
  }
  function move(e: Pointer) {
    const points = touches.current,
      prev = points.get(e.pointerId)
    if (!prev) return
    const next = { x: e.clientX, y: e.clientY }
    if (!panning.current) {
      if (
        layout === 'chaos' ||
        e.pointerType !== 'touch' ||
        !(e.target as Element).closest('.poster') ||
        (e.target as Element).closest('.pin') ||
        Math.hypot(next.x - prev.x, next.y - prev.y) < 5
      )
        return
      e.currentTarget.setPointerCapture(e.pointerId)
      panning.current = true
    }
    e.stopPropagation()
    const second = Array.from(points.entries()).find(([id]) => id !== e.pointerId)?.[1]
    if (second) {
      const dist = (pt: Point) => Math.max(1, Math.hypot(pt.x - second.x, pt.y - second.y))
      const mid = (pt: Point) => ({ x: (pt.x + second.x) / 2, y: (pt.y + second.y) / 2 })
      zoomAt(mid(prev), mid(next), dist(next) / dist(prev))
    } else shift(next.x - prev.x, next.y - prev.y)
    points.set(e.pointerId, next)
  }
  function end(e: Pointer) {
    if (!touches.current.delete(e.pointerId)) return
    if (!touches.current.size) panning.current = false
  }
  // У кромки окна продолжаем двигать камеру, даже если указатель остановился.
  function edge(pt: Point, dt: number) {
    const r = viewport.current!.getBoundingClientRect()
    const speed = (v: number) => clamp((46 - v) / 46, 0, 1) * dt * 0.95
    const x = speed(pt.x - r.left) - speed(r.right - pt.x),
      y = speed(pt.y - r.top) - speed(r.bottom - pt.y)
    if (x || y) shift(x, y)
  }
  return {
    viewport,
    world,
    zoom,
    view,
    at,
    edge,
    draw,
    home,
    events: {
      onPointerDownCapture: down,
      onPointerMoveCapture: move,
      onPointerUpCapture: end,
      onPointerCancelCapture: end,
    },
  }
}
