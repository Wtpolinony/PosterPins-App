import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DOMPurify from 'dompurify'
import { Bold, Italic, Underline } from 'lucide-react'
import { clamp, fonts, keys, sizes } from './themes'

// Разрешаем только текстовую разметку и небольшой список свойств без URL и произвольного CSS.
export function cleanHTML(html: string) {
  const root = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b', 'i', 'u', 'strong', 'em', 'p', 'div', 'span', 'br', 'font'],
    ALLOWED_ATTR: ['style', 'face'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM: true,
  })
  if (!root) return ''
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    const { fontFamily, fontSize, fontWeight, fontStyle, textDecorationLine } = el.style
    const family = (el.getAttribute('face') || fontFamily).replace(/["']/g, '')
    el.removeAttribute('style')
    el.removeAttribute('face')
    if (Object.hasOwn(fonts, family)) el.style.fontFamily = family
    if (/^\d+pt$/.test(fontSize) && sizes.includes(parseInt(fontSize))) el.style.fontSize = fontSize
    if (['bold', 'normal', '700', '400'].includes(fontWeight)) el.style.fontWeight = fontWeight
    if (['italic', 'normal'].includes(fontStyle)) el.style.fontStyle = fontStyle
    if (textDecorationLine === 'underline') el.style.textDecoration = 'underline'
  }
  return root.innerHTML
}

type Props = { html: string; onChange: (html: string) => void; placeholder?: string }
export function RichTextEditor({ html, onChange, placeholder = 'Заметки о фильме…' }: Props) {
  const area = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const saved = useRef<Range | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number }>()
  const [font, setFont] = useState('')
  const [size, setSize] = useState('')
  const [marks, setMarks] = useState<boolean[]>([])
  const commands = ['bold', 'italic', 'underline']
  const pending = useRef('')

  // Не меняем DOM во время набора, иначе курсор будет прыгать в начало.
  useLayoutEffect(() => {
    const el = area.current!
    if (document.activeElement !== el && el.innerHTML !== html) el.innerHTML = cleanHTML(html)
  }, [html])

  useEffect(() => {
    const el = area.current!
    function selection() {
      const sel = getSelection()
      if (!sel?.rangeCount || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) {
        if (!bar.current?.contains(document.activeElement)) setPos(undefined)
        return
      }
      if (document.activeElement !== el && sel.isCollapsed) return
      saved.current = sel.getRangeAt(0).cloneRange()
      const rect = el.getBoundingClientRect()
      const box = sel.isCollapsed ? rect : saved.current.getBoundingClientRect()
      setPos({
        left: clamp(box.left + box.width / 2 - 145, 6, innerWidth - 296),
        top: clamp(box.top > 60 ? box.top - 54 : box.bottom + 8, 6, innerHeight - 55),
      })
      const node = sel.anchorNode!
      const style = getComputedStyle(node instanceof Element ? node : node.parentElement!)
      setFont(style.fontFamily.split(',')[0].replace(/["']/g, ''))
      setSize(String(Math.round(parseFloat(style.fontSize) * 0.75)))
      setMarks(['bold', 'italic', 'underline'].map((cmd) => document.queryCommandState(cmd)))
    }
    function close(e: Event) {
      if (!bar.current?.contains(e.target as Node) && !el.contains(e.target as Node)) setPos(undefined)
    }
    function scroll() {
      if (document.activeElement === el) selection()
    }
    document.addEventListener('selectionchange', selection)
    document.addEventListener('pointerdown', close, true)
    document.addEventListener('focusin', close)
    el.addEventListener('focus', selection)
    el.addEventListener('cameramove', scroll)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', scroll)
    return () => {
      document.removeEventListener('selectionchange', selection)
      document.removeEventListener('pointerdown', close, true)
      document.removeEventListener('focusin', close)
      el.removeEventListener('focus', selection)
      el.removeEventListener('cameramove', scroll)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', scroll)
    }
  }, [])
  function commit() {
    const el = area.current!
    for (const n of el.querySelectorAll<HTMLElement>('font[size="7"]')) {
      n.removeAttribute('size')
      n.style.fontSize = pending.current + 'pt'
    }
    onChange(cleanHTML(el.innerHTML))
  }
  function apply(command: string, value = '') {
    const el = area.current!,
      sel = getSelection()!,
      range = saved.current
    if (!range || !el.contains(range.commonAncestorContainer)) return
    el.focus({ preventScroll: true })
    sel.removeAllRanges()
    if (range.collapsed && value && el.textContent) range.selectNodeContents(el)
    sel.addRange(range)
    // Команда браузера умеет разбивать выделение на нескольких строках, в том числе на iOS.
    document.execCommand('styleWithCSS', false, 'false')
    if (command === 'fontSize') pending.current = value
    document.execCommand(command, false, command === 'fontSize' ? '7' : value)
    commit()
    if (sel.rangeCount) saved.current = sel.getRangeAt(0).cloneRange()
    setMarks(commands.map((cmd) => document.queryCommandState(cmd)))
    if (command === 'fontName') setFont(value)
    if (command === 'fontSize') setSize(value)
  }
  return (
    <>
      <div
        className="editor"
        role="textbox"
        aria-label={placeholder}
        aria-multiline
        data-empty={placeholder}
        contentEditable
        suppressContentEditableWarning
        ref={area}
        onInput={commit}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        onDrop={(e) => e.preventDefault()}
        onPaste={(e) => {
          e.preventDefault()
          document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
        }}
      />
      {pos &&
        createPortal(
          <div
            className="format panel"
            ref={bar}
            style={pos}
            role="toolbar"
            aria-label="Формат текста"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {[Bold, Italic, Underline].map((Icon, i) => (
              <button
                type="button"
                aria-label={['Жирный', 'Курсив', 'Подчёркнутый'][i]}
                aria-pressed={marks[i]}
                key={i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => apply(commands[i])}
              >
                <Icon size={16} />
              </button>
            ))}
            <select aria-label="Шрифт" value={font} onChange={(e) => apply('fontName', e.target.value)}>
              <option value="" disabled>
                Шрифт
              </option>
              {keys(fonts).map((f) => (
                <option key={f} value={f}>
                  {fonts[f]}
                </option>
              ))}
            </select>
            <select
              aria-label="Размер в пунктах"
              value={size}
              onChange={(e) => apply('fontSize', e.target.value)}
            >
              <option value="" disabled>
                pt
              </option>
              {sizes.map((s) => (
                <option value={s} key={s}>
                  {s}pt
                </option>
              ))}
            </select>
          </div>,
          document.body,
        )}
    </>
  )
}
