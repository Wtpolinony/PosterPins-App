import { H, W, type Point, type Pose } from './themes'
import type { Board } from './db'

export type Insertion = { from: number; to: number }

export function previewIndex(i: number, insertion: Insertion | null) {
  if (!insertion) return i
  const { from, to } = insertion
  if (from < i && i <= to) return i - 1
  if (to <= i && i < from) return i + 1
  return i
}

export function gridFor(board: Board, width: number) {
  const count = board.posters.length
  const offset = board.layout === 'rows' ? W / 2 : 0
  const padding = width < 740 ? 14 : width < 1024 ? 72 : 92
  const available = Math.max(1, width - padding * 2)
  const fit = Math.floor((available + 32 - offset) / (W + 32))
  // На большой стене для короткой подборки тоже оставляем несколько рядов.
  const columns = board.gridColumns || Math.max(2, Math.min(fit, Math.ceil(Math.sqrt(count))))
  const gridWidth = columns * (W + 32) - 32 + offset
  const left = 24
  function cell(i: number): Pose {
    const col = i % columns,
      row = Math.floor(i / columns)
    return {
      x: left + col * (W + 32) + (row % 2) * offset,
      y: 54 + row * (H + 36) + (board.layout === 'columns' && col % 2 ? H / 2 : 0),
      angle: 0,
    }
  }
  function nearest(pt: Point) {
    let index = 0,
      distance = Infinity
    for (let i = 0; i < count; i++) {
      const { x, y } = cell(i)
      const d = (pt.x - x) ** 2 + (pt.y - y) ** 2
      if (d < distance) {
        index = i
        distance = d
      }
    }
    return index
  }
  return { cell, nearest, center: left + gridWidth / 2, scale: Math.min(1, available / gridWidth) }
}
