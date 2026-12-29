import { ChevronDown, CircleCheck, CircleDashed, CirclePlay } from 'lucide-react'
import type { ReactNode } from 'react'

const headings = {
  'Не начаты': { icon: CircleDashed, color: 'text-[var(--muted)]' },
  'В работе': { icon: CirclePlay, color: 'text-accent' },
  Завершены: { icon: CircleCheck, color: 'text-[var(--success)]' },
}

export function ProgressGrid({ count, children }: { count: number; children: ReactNode }) {
  const columns = count === 3 ? 'min-[1200px]:grid-cols-3' : count === 2 ? 'md:grid-cols-2' : ''
  return <div className={'grid items-start gap-4 ' + columns}>{children}</div>
}

export function ProgressList({
  title,
  count,
  empty,
  expanded,
  toggle,
  children,
}: {
  title: keyof typeof headings
  count: number
  empty: string
  expanded: boolean
  toggle: () => void
  children: ReactNode
}) {
  const { icon: Icon, color } = headings[title]
  return (
    <section aria-label={title} className="panel min-w-0 px-4 pb-4">
      <h3>
        <button
          type="button"
          aria-expanded={expanded}
          className="progress-toggle flex w-full items-center gap-2 pt-4 text-left"
          onClick={toggle}
        >
          <Icon size={18} className={color + ' shrink-0'} />
          {title}
          <span className="progress-count tabular-nums">{count}</span>
          <ChevronDown
            size={16}
            className={'ml-auto shrink-0 text-[var(--muted)] ' + (expanded ? '' : '-rotate-90')}
          />
        </button>
      </h3>
      {expanded && (count ? children : <small className="mt-3">{empty}</small>)}
    </section>
  )
}
