import { useState, useRef, useEffect } from 'react'
import { Sun, Moon, Check, Download, Upload, ImagePlus, Trash2 } from 'lucide-react'
import { isTauri } from '@tauri-apps/api/core'
import { Capacitor } from '@capacitor/core'
import { Confirm, Modal } from './BoardSwitcher'
import { compress, uid, validate, type Library, type Board, type Edit, type Change } from './db'
import { keys, tension, papers, walls, fields, ratings, pinColors, colorNames } from './themes'

export function Palette<T extends keyof typeof colorNames>({
  options,
  select,
  value,
}: {
  options: Record<T, string>
  select: (color: T) => void
  value?: T
}) {
  return (
    <div className="palette">
      {keys(options).map((c) => (
        <button
          type="button"
          key={c}
          title={colorNames[c]}
          aria-label={colorNames[c]}
          style={{ background: options[c] }}
          onClick={() => select(c)}
        >
          {value === c && <Check size={16} color={c === 'black' ? 'white' : '#211c14'} />}
        </button>
      ))}
    </div>
  )
}

export function TensionMenu({
  value,
  select,
}: {
  value: Board['sag']
  select: (sag: Board['sag']) => void
}) {
  return (
    <label className="tension">
      Провисание
      <select
        aria-label="Провисание"
        value={value}
        onChange={(e) => select(e.target.value as Board['sag'])}
      >
        {keys(tension).map((k) => (
          <option key={k} value={k}>
            {tension[k]}
          </option>
        ))}
      </select>
    </label>
  )
}

async function download(data: Library) {
  const filename = 'PosterPins-' + new Date().toISOString().slice(0, 10) + '.json',
    text = JSON.stringify(data)
  if (isTauri()) {
    const { save } = await import('@tauri-apps/plugin-dialog')
    const path = await save({ defaultPath: filename, filters: [{ name: 'JSON', extensions: ['json'] }] })
    if (path) await (await import('@tauri-apps/plugin-fs')).writeTextFile(path, text)
  } else if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const { Share } = await import('@capacitor/share')
    const { uri } = await Filesystem.writeFile({
      path: filename,
      directory: Directory.Cache,
      data: text,
      encoding: Encoding.UTF8,
    })
    await Share.share({ files: [uri], title: 'Коллекция PosterPins' })
  } else {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
}

export function SettingsModal({
  b,
  edit,
  data,
  replace,
  change,
  close,
}: {
  b: Board
  edit: Edit
  data: Library
  replace: Change
  change: Change
  close: () => void
}) {
  const [uploading, busy] = useState(false)
  const [wallError, fail] = useState('')
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  const add = useRef<(src: string) => void>(() => {})
  add.current = (src) => {
    const existing = b.backgrounds.find((id) => data.images[id] === src)
    if (existing) {
      edit({ background: existing })
      return
    }
    const id = uid()
    change({
      ...data,
      images: { ...data.images, [id]: src },
      boards: data.boards.map((v) =>
        v === b ? { ...b, backgrounds: [...b.backgrounds, id], background: id } : v,
      ),
    })
  }
  async function upload(file: File) {
    fail('')
    busy(true)
    try {
      const src = await compress(file, true)
      if (active.current) add.current(src)
    } catch {
      fail('Не удалось прочитать фон. Выберите JPEG, PNG или WebP.')
    } finally {
      busy(false)
    }
  }
  const [backup, setBackup] = useState<Library>()
  const [error, setError] = useState('')
  const [tab, setTab] = useState(0)
  async function read(file: File) {
    try {
      setBackup(validate(JSON.parse(await file.text())))
      setError('')
    } catch {
      setError('Файл повреждён или имеет другой формат. Коллекция не изменилась.')
    }
  }
  return (
    <Modal title="Настройки" close={close}>
      <div className="tabs">
        {['Доска', 'Оборот', 'Данные'].map((name, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {name}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <div className="space-y-4">
          <div className="theme-choice">
            <h3>Тема приложения</h3>
            <div className="tabs" role="group" aria-label="Тема приложения">
              <button
                aria-pressed={data.theme === 'light'}
                onClick={() => change({ ...data, theme: 'light' })}
              >
                <Sun size={16} />
                Светлая
              </button>
              <button
                aria-pressed={data.theme === 'dark'}
                onClick={() => change({ ...data, theme: 'dark' })}
              >
                <Moon size={16} />
                Тёмная
              </button>
            </div>
          </div>
          <h3 className="wrap-anywhere">Фон · {b.name}</h3>
          <div className="grid grid-cols-2 gap-3">
            {keys(walls).map((w) => (
              <button
                className="sample"
                key={w}
                onClick={() => edit({ wall: w, background: undefined })}
              >
                <div className={'texture ' + w} data-on={!b.background && b.wall === w}>
                  {!b.background && b.wall === w && <Check size={20} />}
                </div>
                {walls[w]}
              </button>
            ))}
          </div>
          <div className="personal-walls">
            <label className="btn w-full">
              <ImagePlus size={18} />
              {uploading ? 'Обработка…' : 'Загрузить свой фон'}
              <input
                className="sr-only"
                aria-label="Загрузить свой фон"
                disabled={uploading}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) void upload(file)
                  e.target.value = ''
                }}
              />
            </label>
            {wallError && (
              <p role="alert" className="delete">
                {wallError}
              </p>
            )}
            {b.backgrounds.length > 0 && (
              <div className="gallery">
                {b.backgrounds.map((id, i) => (
                  <button
                    key={id}
                    className="sample"
                    aria-label={'Свой фон ' + (i + 1)}
                    onClick={() => edit({ background: id })}
                  >
                    <div
                      className="texture"
                      style={{ backgroundImage: 'url("' + data.images[id] + '")' }}
                      data-on={b.background === id}
                    >
                      {b.background === id && <Check size={20} />}
                    </div>
                  </button>
                ))}
              </div>
            )}
            {b.background && (
              <>
                <div className="wall-style">
                  <button
                    aria-pressed={b.backgroundMode === 'cover'}
                    onClick={() => edit({ backgroundMode: 'cover' })}
                  >
                    На весь экран
                  </button>
                  <button
                    aria-pressed={b.backgroundMode === 'tile'}
                    onClick={() => edit({ backgroundMode: 'tile' })}
                  >
                    Повторять
                  </button>
                  <button
                    className="icon delete"
                    title="Удалить свой фон"
                    onClick={() =>
                      edit({
                        background: undefined,
                        backgrounds: b.backgrounds.filter((id) => id !== b.background),
                      })
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                <label className="shade">
                  Затемнение
                  <input
                    type="range"
                    min="0"
                    max="85"
                    step="5"
                    value={b.shade}
                    onChange={(e) => edit({ shade: +e.target.value })}
                  />
                  <span>{b.shade}%</span>
                </label>
              </>
            )}
          </div>
          <h3>Нити на доске</h3>
          <TensionMenu value={b.sag} select={(sag) => edit({ sag })} />
          {b.wires.some((w) => w.sag) && (
            <button
              className="btn w-full"
              onClick={() => edit({ wires: b.wires.map((w) => ({ ...w, sag: undefined })) })}
            >
              Применить ко всем нитям
            </button>
          )}
          <h3>Цвет булавок по умолчанию</h3>
          <Palette options={pinColors} value={b.pin} select={(pin) => edit({ pin })} />
        </div>
      )}
      {tab === 1 && (
        <div className="space-y-5">
          <label>
            Бумага
            <select
              className="input"
              value={b.paper}
              onChange={(e) => edit({ paper: e.target.value as Board['paper'] })}
            >
              {keys(papers).map((k) => (
                <option key={k} value={k}>
                  {papers[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Формат оценки
            <select
              className="input"
              value={b.format}
              onChange={(e) => edit({ format: e.target.value as Board['format'] })}
            >
              {keys(ratings).map((k) => (
                <option key={k} value={k}>
                  {ratings[k]}
                </option>
              ))}
            </select>
          </label>
          <h3>Поля на обороте</h3>
          {keys(fields).map((k) => (
            <label key={k} className="flex items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-amber-400"
                checked={b.visible[k]}
                onChange={() => edit({ visible: { ...b.visible, [k]: !b.visible[k] } })}
              />
              {fields[k]}
            </label>
          ))}
        </div>
      )}
      {tab === 2 && (
        <div className="space-y-4">
          <h3>Резервная копия</h3>
          <p className="muted">
            Коллекция хранится только на этом устройстве. Сохраните все доски, зеркала, вишлист и
            изображения в одном файле для переноса или восстановления.
          </p>
          <button
            className="btn w-full"
            onClick={() => download(data).catch(() => setError('Не удалось сохранить файл.'))}
          >
            <Download size={18} />
            Экспорт всего в .json
          </button>
          <label className="btn w-full">
            <Upload size={18} />
            Импорт из .json
            <input
              className="sr-only"
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void read(file)
                e.target.value = ''
              }}
            />
          </label>
          {error && (
            <p role="alert" className="delete">
              {error}
            </p>
          )}
          {backup && (
            <Confirm
              title="Заменить коллекцию?"
              label="Восстановить"
              close={() => setBackup(undefined)}
              ok={() => {
                replace(backup)
                close()
              }}
            >
              Текущие данные будут заменены данными из файла. Досок и зеркал в копии —{' '}
              {backup.boards.length}, фильмов в вишлисте — {backup.wishlist.length}.
            </Confirm>
          )}
        </div>
      )}
    </Modal>
  )
}
