import { useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { GripHorizontal, Palette as Paint, X } from 'lucide-react'
import { Movable, type MotionProps } from './PosterCard'
import { RichTextEditor } from './RichTextEditor'
import { Confirm } from './BoardSwitcher'
import { Palette } from './SettingsModal'
import { noteColors } from './themes'
import type { Note } from './db'

export function StickyNote({
  note,
  update,
  remove,
  ...movement
}: MotionProps & { note: Note; update: (p: Partial<Note>) => void; remove: () => void }) {
  const [menu, toggle] = useState(false)
  const [confirm, ask] = useState(false)
  return (
    <Movable {...movement} className="sticky" label="Стикер">
      <div
        className="sheet"
        style={{ '--paper': noteColors[note.color] } as CSSProperties}
        onFocus={movement.raise}
      >
        <div className="note-top">
          <button title="Цвет стикера" onClick={() => toggle(!menu)}>
            <Paint size={18} />
          </button>
          <GripHorizontal size={23} />
          <button title="Удалить стикер" onClick={() => ask(true)}>
            <X size={18} />
          </button>
        </div>
        {menu && (
          <Palette
            options={noteColors}
            value={note.color}
            select={(color) => {
              update({ color })
              toggle(false)
            }}
          />
        )}
        <RichTextEditor html={note.html} placeholder="Написать…" onChange={(html) => update({ html })} />
      </div>
      {confirm &&
        createPortal(
          <Confirm title="Удалить стикер?" close={() => ask(false)} ok={remove}>
            Текст стикера будет удалён с этой доски.
          </Confirm>,
          document.body,
        )}
    </Movable>
  )
}
