import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { BlockKind } from '../model/commands'
import { tools } from './labels'
import './slash.css'

type Props = {
  anchor: HTMLTextAreaElement
  id: string
  options: BlockKind[]
  active: number
  choose: (kind: BlockKind) => void
}

export function SlashMenu({ anchor, id, options, active, choose }: Props) {
  const popup = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const menu = popup.current!
    const viewport = window.visualViewport
    function align() {
      const rect = anchor.getBoundingClientRect()
      const top = (viewport?.offsetTop ?? 0) + 10
      const bottom = top + (viewport?.height ?? window.innerHeight) - 20
      const right = (viewport?.width ?? window.innerWidth) + (viewport?.offsetLeft ?? 0) - 12
      const below = bottom - rect.bottom - 6
      const above = rect.top - top - 6
      const upward = below < 270 && above > below
      menu.style.maxHeight = Math.min(330, Math.max(98, upward ? above : below)) + 'px'
      const y = upward ? rect.top - 6 - menu.offsetHeight : rect.bottom + 6
      menu.style.top = Math.max(top, Math.min(y, bottom - menu.offsetHeight)) + 'px'
      menu.style.left = Math.max(12, Math.min(rect.left, right - menu.offsetWidth)) + 'px'
    }
    align()
    window.addEventListener('resize', align)
    window.addEventListener('scroll', align)
    viewport?.addEventListener('resize', align)
    viewport?.addEventListener('scroll', align)
    return () => {
      window.removeEventListener('resize', align)
      window.removeEventListener('scroll', align)
      viewport?.removeEventListener('resize', align)
      viewport?.removeEventListener('scroll', align)
    }
  }, [anchor, options.length])
  useLayoutEffect(() => {
    popup.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [active, options.length])
  return createPortal(
    <div
      ref={popup}
      className="slash-menu"
      id={id}
      role="listbox"
      aria-label="Выбор блока"
      onMouseDown={(e) => e.preventDefault()}
    >
      <small>Добавить блок</small>
      {options.map((kind, i) => {
        const { icon: Icon, label } = tools[kind]
        return (
          <button
            key={kind}
            role="option"
            tabIndex={-1}
            aria-selected={i === active}
            id={id + '-' + i}
            onClick={() => choose(kind)}
          >
            <Icon size={18} />
            {label}
            {i === active && <kbd aria-hidden="true">↵</kbd>}
          </button>
        )
      })}
      {!options.length && <p>Нет подходящих блоков</p>}
    </div>,
    document.body,
  )
}
