import { createStore, entries, promisifyRequest } from 'idb-keyval'
import { z } from 'zod'
import {
  keys,
  walls,
  tension,
  threadColors,
  papers,
  ratings,
  fields,
  layouts,
  tilts,
  noteColors,
  pinColors,
  type Point,
} from './themes'
import { cleanHTML } from './RichTextEditor'

const originals = import.meta.glob<string>('./art/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const covers = Object.fromEntries(
  Object.entries(originals).map(([path, src]) => [
    path.slice(6, -4),
    'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(src),
  ]),
)
const key = z
  .string()
  .regex(/^[a-zA-Z0-9-]{1,80}$/)
  .refine((k) => k !== 'meta' && !Object.hasOwn(Object.prototype, k))
const pin = z.object({
  id: key,
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  color: z.enum(keys(pinColors)),
})
const wire = z.object({
  id: key,
  from: key,
  to: key,
  color: z.enum(keys(threadColors)),
  sag: z.enum(keys(tension)).optional(),
})
const item = {
  id: key,
  x: z.number().min(-1e6).max(1e6),
  y: z.number().min(-1e6).max(1e6),
  angle: z.number().min(-6).max(6),
  z: z.number().int().nonnegative(),
  html: z.string().transform(cleanHTML),
}
const poster = z.object({
  ...item,
  manualAngle: z.number().min(-180).max(180).optional(),
  title: z.string(),
  image: key,
  pins: z.array(pin),
  year: z.string(),
  first: z.string(),
  again: z.string(),
  views: z.number().int().nonnegative(),
  rating: z.number().min(0).max(10),
})
const note = z.object({ ...item, color: z.enum(keys(noteColors)) })
const board = z.object({
  id: key,
  name: z.string().trim().min(1),
  parent: key.nullable(),
  wall: z.enum(keys(walls)),
  backgrounds: z.array(key).default([]),
  background: key.optional(),
  backgroundMode: z.enum(['cover', 'tile']).default('cover'),
  shade: z.number().min(0).max(85).default(20),
  layout: z.enum(keys(layouts)),
  gridColumns: z.union([z.literal(0), z.number().int().min(2).max(6)]).default(0),
  tiltMode: z.enum(keys(tilts)).default('random'),
  paper: z.enum(keys(papers)),
  format: z.enum(keys(ratings)),
  visible: z.record(z.enum(keys(fields)), z.boolean()),
  pin: pin.shape.color,
  thread: wire.shape.color,
  sag: z.enum(keys(tension)).default('normal'),
  posters: z.array(poster),
  notes: z.array(note),
  wires: z.array(wire),
})
const schema = z.object({
  version: z.literal(1),
  theme: z.enum(['dark', 'light']).default('dark'),
  active: key,
  boards: z.array(board).min(1),
  wishlist: z.array(poster),
  images: z.record(
    key,
    z
      .string()
      .refine(
        (src) =>
          Object.values(covers).includes(src) ||
          /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(src),
      ),
  ),
})
export type Library = z.infer<typeof schema>
export type Board = z.infer<typeof board>
export type Poster = z.infer<typeof poster>
export type Note = z.infer<typeof note>
export type Pin = z.infer<typeof pin>
export type Edit = (change: Partial<Board>) => void
export type Change = (data: Library) => void
export const uid = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
export const topZ = (b: Board) =>
  Math.max(0, ...b.posters.map((p) => p.z), ...b.notes.map((n) => n.z)) + 1
export const tilt = () => Math.round(Math.random() * 120 - 60) / 10

export function newBoard(name: string): Board {
  return {
    id: uid(),
    name,
    parent: null,
    posters: [],
    notes: [],
    wires: [],
    wall: 'loft',
    backgrounds: [],
    backgroundMode: 'cover',
    shade: 20,
    layout: 'chaos',
    tiltMode: 'random',
    gridColumns: 0,
    paper: 'ruled',
    format: 'half',
    pin: 'red',
    thread: 'red',
    sag: 'normal',
    visible: { year: true, first: true, again: false, views: true, rating: true },
  }
}
export function film(title: string, image: string, year = ''): Poster {
  return {
    id: uid(),
    title,
    image,
    year,
    first: '',
    again: '',
    views: 0,
    rating: 0,
    x: 0,
    y: 0,
    angle: tilt(),
    z: 1,
    html: '',
    pins: [],
  }
}
export function withoutPin(b: Board, ids: string[]) {
  return b.wires.filter((w) => !ids.includes(w.from) && !ids.includes(w.to))
}
export function place(p: Poster, b: Board, point: Point) {
  return { ...p, ...point, z: topZ(b), id: uid(), pins: [] }
}

// Демоданные создаются ровно один раз. Для узкого экрана раскладываем те же карточки в два ряда.
export function demo(compact: boolean): Library {
  const b = newBoard('Любимые фильмы')
  const poses = compact
    ? [
        [36, 60, -5],
        [361, 101, 4],
        [55, 607, 3],
        [362, 536, -4],
      ]
    : [
        [159, 162, -5],
        [490, 75, 4],
        [774, 289, -4],
        [1074, 131, 5],
      ]
  b.posters = [
    film('Интерстеллар', 'interstellar', '2014'),
    film('Дюна', 'dune', '2021'),
    film('Отель «Гранд Будапешт»', 'budapest', '2014'),
    film('Драйв', 'drive', '2011'),
  ].map((p, i) => {
    const [x, y, angle] = poses[i]
    return {
      ...p,
      x,
      y,
      angle,
      z: i + 1,
      views: 1,
      rating: [10, 9, 9, 8][i],
      pins: i < 2 ? [{ id: uid(), color: 'red' as const, x: i ? 39 : 75, y: i ? 6 : 3.2 }] : [],
    }
  })
  b.wires = [{ id: uid(), from: b.posters[0].pins[0].id, to: b.posters[1].pins[0].id, color: 'red' }]
  b.notes = [
    {
      id: uid(),
      color: 'yellow',
      angle: compact ? -4 : 5,
      z: 5,
      x: compact ? 192 : 406,
      y: compact ? 414 : 507,
      html: '<b><span style="font-family:Caveat;font-size:22pt">Пересмотреть</span></b><br><span style="font-size:21pt">на выходных!</span><br><span style="font-family:PT Serif;font-size:28pt">♡</span>',
    },
  ]
  return {
    version: 1,
    theme: 'dark',
    boards: [b],
    active: b.id,
    images: covers,
    wishlist: [
      film('Бегущий по лезвию 2049', 'blade', '2017'),
      film('Головокружение', 'vertigo', '1958'),
    ],
  }
}

export function validate(data: unknown) {
  const lib = schema.parse(data)
  const check = (ok: unknown) => {
    if (!ok) throw new Error('Повреждены связи в коллекции')
  }
  const unique = (list: { id: string }[]) => check(new Set(list.map((p) => p.id)).size === list.length)
  unique(lib.boards)
  unique(lib.wishlist)
  check(lib.boards.some((b) => b.id === lib.active))
  for (const b of lib.boards) {
    check(!b.parent || lib.boards.some((p) => p.id === b.parent && !p.parent))
    check(new Set(b.backgrounds).size === b.backgrounds.length)
    check(!b.background || b.backgrounds.includes(b.background))
    for (const id of b.backgrounds) check(Object.hasOwn(lib.images, id))
    const pins = b.posters.flatMap((p) => p.pins)
    unique([...b.notes, ...b.posters])
    unique(pins)
    unique(b.wires)
    const ids = new Set(pins.map((p) => p.id))
    for (const w of b.wires) check(ids.has(w.from) && ids.has(w.to) && w.from !== w.to)
  }
  for (const p of [...lib.wishlist, ...lib.boards.flatMap((b) => b.posters)])
    check(Object.hasOwn(lib.images, p.image))
  return lib
}

// Картинки имеют собственные ключи. Копии досок ссылаются на одни и те же неизменяемые данные.
const db = createStore('PosterPins', 'collection')
let lastImages: Library['images'] = {}
export async function load() {
  const rows = await entries<string, unknown>(db)
  if (rows.length === 0) return demo(innerWidth < 740)
  const { meta, ...images } = Object.fromEntries(rows)
  const lib = validate({ ...(meta as object), images })
  lastImages = lib.images
  return lib
}
export function compactLibrary(lib: Library) {
  const used = new Set([...lib.wishlist, ...lib.boards.flatMap((b) => b.posters)].map((p) => p.image))
  for (const b of lib.boards) for (const id of b.backgrounds) used.add(id)
  if (Object.keys(lib.images).every((k) => used.has(k))) return lib
  return {
    ...lib,
    images: Object.fromEntries(Object.entries(lib.images).filter(([id]) => used.has(id))),
  }
}
export async function save({ images, ...meta }: Library) {
  // Одна транзакция исключает частичное восстановление из резервной копии.
  await db('readwrite', (store) => {
    store.put(meta, 'meta')
    if (lastImages !== images) {
      for (const [key, value] of Object.entries(images))
        if (lastImages[key] !== value) store.put(value, key)
      for (const key of Object.keys(lastImages)) if (!Object.hasOwn(images, key)) store.delete(key)
    }
    return promisifyRequest(store.transaction)
  })
  lastImages = images
}
export async function compress(input: File | string, background = false) {
  if (typeof input === 'string' && !/^https?:\/\//i.test(input))
    throw new Error('Нужна прямая ссылка HTTP или HTTPS')
  const blob =
    typeof input === 'string'
      ? await fetch(input, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) }).then(
          (r) => {
            if (!r.ok) throw Error()
            return r.blob()
          },
        )
      : input
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (!img.naturalWidth || img.naturalHeight / img.naturalWidth > 12)
      throw new Error('Неподходящий размер')
    const canvas = document.createElement('canvas')
    // Для фона важна чёткость на всём экране. Ограничиваем длинную сторону вместо ширины обложки.
    const ratio = background
      ? Math.min(1, 2560 / Math.max(img.naturalWidth, img.naturalHeight))
      : Math.min(1, 600 / img.naturalWidth)
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const webp = canvas.toDataURL('image/webp', background ? 0.88 : 0.8)
    return webp.startsWith('data:image/webp;') ? webp : canvas.toDataURL('image/jpeg', 0.8)
  } finally {
    URL.revokeObjectURL(url)
  }
}
