import { useRef, useEffect, useState, type FormEvent } from 'react'
import { Bookmark, ChevronLeft, ChevronRight, CloudUpload, Link2, Plus, Trash2 } from 'lucide-react'
import { motion } from 'framer-motion'
import { film, uid, compress, type Poster, type Library } from './db'
import { Confirm, Modal } from './BoardSwitcher'

type Add = (p: Poster, wish: boolean, src?: string) => void
export function AddFilm({ close, add }: { close: () => void; add: Add }) {
  const [title, setTitle] = useState(''),
    [link, setLink] = useState(''),
    [src, setSrc] = useState('')
  const [remote, setRemote] = useState(false),
    [busy, setBusy] = useState(false),
    [wish, setWish] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(true)
  useEffect(
    () => () => {
      active.current = false
    },
    [],
  )
  async function read(input: string | File) {
    setError('')
    setSrc('')
    setBusy(true)
    try {
      const data = await compress(input)
      setSrc(data)
      if (!title && typeof input !== 'string') setTitle(input.name.replace(/\.[^.]*$/, ''))
      return data
    } catch {
      setError(
        typeof input === 'string'
          ? 'Проверьте ссылку. Если сайт блокирует доступ, сохраните постер и загрузите файл.'
          : 'Не удалось прочитать изображение. Попробуйте JPEG, PNG или WebP.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    const image = src || (remote && (await read(link)))
    if (active.current && image && title.trim()) {
      add(film(title.trim(), uid()), wish, image)
      close()
    }
  }
  return (
    <Modal title="Добавить фильм" close={close}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="tabs">
          {['С устройства', 'По ссылке'].map((m, i) => (
            <button
              key={m}
              type="button"
              disabled={busy}
              aria-pressed={remote === !!i}
              onClick={() => {
                setRemote(!!i)
                setSrc('')
                setError('')
              }}
            >
              {m}
            </button>
          ))}
        </div>
        {remote ? (
          <label>
            Ссылка на постер
            <div className="flex items-center gap-2">
              <Link2 size={17} />
              <input
                className="input"
                type="url"
                required
                disabled={busy}
                placeholder="https://…"
                value={link}
                onChange={(e) => {
                  setLink(e.target.value)
                  setSrc('')
                }}
              />
            </div>
          </label>
        ) : (
          <label
            className="upload"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const file = e.dataTransfer.files[0]
              if (file && !busy) void read(file)
            }}
          >
            <input
              type="file"
              className="sr-only"
              aria-label="Загрузить постер"
              disabled={busy}
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void read(f)
              }}
            />
            {src ? (
              <img src={src} alt="Загруженный постер" />
            ) : (
              <>
                <CloudUpload size={30} />
                Выбрать постер
              </>
            )}
          </label>
        )}
        <label>
          Название фильма
          <input
            required
            autoFocus
            className="input"
            placeholder="Например, Интерстеллар"
            disabled={busy && remote}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Куда добавить
          <select
            className="input"
            disabled={busy && remote}
            value={wish ? 'wish' : 'wall'}
            onChange={(e) => setWish(e.target.value === 'wish')}
          >
            <option value="wall">На текущую доску</option>
            <option value="wish">В вишлист</option>
          </select>
        </label>
        {error && (
          <p role="alert" className="delete">
            {error}
          </p>
        )}
        <button
          className="btn primary w-full"
          disabled={busy || !title.trim() || !(remote ? link : src)}
        >
          <Plus size={18} />
          {busy ? 'Загрузка…' : 'Добавить'}
        </button>
      </form>
    </Modal>
  )
}

export function WishlistStack({
  data,
  add,
  remove,
}: {
  data: Library
  add: Add
  remove: (p: Poster) => void
}) {
  const [open, toggle] = useState(false),
    [index, setIndex] = useState(0),
    [confirm, ask] = useState(false)
  const { wishlist: list, images } = data
  const n = list.length,
    i = Math.min(index, n - 1),
    p = list[i]
  return (
    <>
      <button
        className="wishlist"
        onClick={() => {
          setIndex(0)
          toggle(true)
        }}
        aria-label={'Вишлист · ' + n}
      >
        <div className="stack">
          {list
            .slice(0, 3)
            .reverse()
            .map((v) => (
              <img key={v.id} src={images[v.image]} alt="" />
            ))}
          {!n && <Bookmark size={26} />}
          <em>{n}</em>
        </div>
        <span>Вишлист</span>
      </button>
      {open && (
        <Modal close={() => toggle(false)} title="Вишлист">
          {p ? (
            <div className="text-center space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  className="icon"
                  aria-label="Предыдущий фильм"
                  disabled={n === 1}
                  onClick={() => setIndex((i + n - 1) % n)}
                >
                  <ChevronLeft />
                </button>
                <motion.img
                  key={p.id}
                  className="wish-cover"
                  initial={{ opacity: 0, rotate: -3, x: -18 }}
                  animate={{ opacity: 1, rotate: 0, x: 0 }}
                  src={images[p.image]}
                  alt={p.title}
                />
                <button
                  className="icon"
                  aria-label="Следующий фильм"
                  disabled={n === 1}
                  onClick={() => setIndex((i + 1) % n)}
                >
                  <ChevronRight />
                </button>
              </div>
              <h3 className="wrap-anywhere">{p.title}</h3>
              <div className="muted">
                {i + 1} / {n}
              </div>
              <div className="flex gap-2">
                <button
                  className="btn primary flex-1"
                  onClick={() => {
                    add(p, false)
                    toggle(false)
                  }}
                >
                  Повесить на стену
                </button>
                <button className="icon" aria-label="Удалить из вишлиста" onClick={() => ask(true)}>
                  <Trash2 size={18} />
                </button>
              </div>
              {confirm && (
                <Confirm
                  title="Удалить из вишлиста?"
                  close={() => ask(false)}
                  ok={() => {
                    remove(p)
                    ask(false)
                  }}
                >
                  {p.title}
                </Confirm>
              )}
            </div>
          ) : (
            <p className="muted">
              Здесь пока пусто. При добавлении фильма выберите «В вишлист» или отправьте сюда постер с
              его оборота.
            </p>
          )}
        </Modal>
      )}
    </>
  )
}
