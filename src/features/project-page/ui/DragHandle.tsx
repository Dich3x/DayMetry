import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { GripVertical } from 'lucide-react'
import { editPage, moveBeside } from '@/entities/journal'
import './drag.css'

type Target = { row: HTMLElement; edge: 'before' | 'after' }

// Measure the stationary rows, ignoring the preview that follows the pointer.
function destination(source: HTMLElement, y: number): Target | undefined {
  const siblings = source.parentElement!.querySelectorAll<HTMLElement>('[data-block-id]')
  let last: HTMLElement | undefined
  for (const row of siblings) {
    if (row === source) continue
    const rect = row.getBoundingClientRect()
    if (y < rect.top + rect.height / 2) return { row, edge: 'before' }
    last = row
  }
  if (last) return { row: last, edge: 'after' }
}

function track(
  handle: HTMLButtonElement,
  event: ReactPointerEvent<HTMLButtonElement>,
  drop: (target: Target) => void,
  onStart: () => void,
) {
  const row = handle.closest<HTMLElement>('[data-block-id]')!
  const list = row.parentElement!
  const pointer = event.pointerId
  const navigation = document.querySelector<HTMLElement>('nav.mobile')
  const start = event.clientY
  const origin = start - row.getBoundingClientRect().top
  const controller = new AbortController()
  const opts = { signal: controller.signal }
  let y = start
  let frame = 0
  let moving = false
  let target: Target | undefined
  handle.setPointerCapture(pointer)

  function preview() {
    const rect = row.getBoundingClientRect()
    const bounds = list.getBoundingClientRect()
    const top = Math.max(bounds.top, Math.min(y - origin, bounds.bottom - rect.height))
    row.style.setProperty('--shift', top - rect.top + 'px')
    if (target) delete target.row.dataset.drop
    target = destination(row, y)
    if (target) target.row.dataset.drop = target.edge
  }
  function autoScroll() {
    const bounds = list.getBoundingClientRect()
    const bottom = window.innerHeight - (navigation?.offsetHeight ?? 0)
    const speed =
      y < 64 && bounds.top < 0
        ? -Math.ceil((64 - y) / 4)
        : y > bottom - 64 && bounds.bottom > bottom
          ? Math.ceil((y - bottom + 64) / 4)
          : 0
    if (speed) {
      window.scrollBy(0, Math.max(-18, Math.min(speed, 18)))
      preview()
    }
    frame = requestAnimationFrame(autoScroll)
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    y = e.clientY
    if (!moving) {
      if (Math.abs(y - start) < 5) return
      moving = true
      onStart()
      row.dataset.moving = 'true'
      frame = requestAnimationFrame(autoScroll)
    }
    preview()
  }
  function cancel() {
    if (controller.signal.aborted) return
    controller.abort()
    cancelAnimationFrame(frame)
    if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer)
    if (target) delete target.row.dataset.drop
    delete row.dataset.moving
    row.style.removeProperty('--shift')
  }
  handle.addEventListener('pointermove', move, opts)
  handle.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId !== pointer) return
      if (moving) {
        y = e.clientY
        preview()
      }
      cancel()
      if (target) drop(target)
    },
    opts,
  )
  for (const name of ['pointercancel', 'lostpointercapture'] as const) {
    handle.addEventListener(
      name,
      (e) => {
        if (e.pointerId === pointer) cancel()
      },
      opts,
    )
  }
  window.addEventListener('blur', cancel, opts)
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') cancel()
    },
    opts,
  )
  return cancel
}

type HandleProps = {
  id: string
  pageId: string
  index: number
  toggle: () => void
  move: (step: number) => void
}
export function DragHandle({ id, pageId, index, toggle, move }: HandleProps) {
  const stop = useRef<() => void>(undefined)
  const dragged = useRef(false)
  useEffect(() => () => stop.current?.(), [])
  return (
    <button
      type="button"
      className="drag-handle"
      aria-label={'Перетащить блок ' + (index + 1)}
      title="Перетащить блок · Стрелки вверх и вниз"
      aria-keyshortcuts="ArrowUp ArrowDown"
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        stop.current?.()
        dragged.current = false
        stop.current = track(
          e.currentTarget,
          e,
          ({ row, edge }) => {
            const anchor = row.dataset.blockId
            if (anchor) void editPage(pageId, (p) => moveBeside(p.blocks, id, anchor, edge))
          },
          () => {
            dragged.current = true
          },
        )
      }}
      onClick={(e) => {
        if (!dragged.current || !e.detail) toggle()
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault()
          move(e.key === 'ArrowDown' ? 1 : -1)
        }
      }}
    >
      <GripVertical size={18} />
    </button>
  )
}
