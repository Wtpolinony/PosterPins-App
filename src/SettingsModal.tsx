import { useState } from 'react'
import { Check, Download, Upload } from 'lucide-react'
import { isTauri } from '@tauri-apps/api/core'
import { Capacitor } from '@capacitor/core'
import { Confirm, Modal } from './BoardSwitcher'
import { validate, type Library, type Board, type Edit, type Change } from './db'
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
  close,
}: {
  b: Board
  edit: Edit
  data: Library
  replace: Change
  close: () => void
}) {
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
          <h3 className="wrap-anywhere">Фон · {b.name}</h3>
          <div className="grid grid-cols-2 gap-3">
            {keys(walls).map((w) => (
              <button className="sample" key={w} onClick={() => edit({ wall: w })}>
                <div className={'texture ' + w} data-on={b.wall === w}>
                  {b.wall === w && <Check size={20} />}
                </div>
                {walls[w]}
              </button>
            ))}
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
