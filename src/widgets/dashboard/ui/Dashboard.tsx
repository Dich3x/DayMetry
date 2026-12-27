import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { MultiSelect } from '@/shared/ui/MultiSelect'
import {
  memberships,
  matchesGroups,
  type Journal,
  type Template,
  spans,
  sameActivity,
  type Timer,
  duration,
  timerClock,
  timeLabel,
  timerLabel,
  type PomodoroPosition,
  groupOf,
  measurements,
  distribution,
  type Entry,
  type Activity,
} from '@/entities/journal'
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Pencil,
  Play,
  Sparkles,
  Pause,
  Square,
  ArrowRight,
  Plus,
  ListFilter,
} from 'lucide-react'
import { useState, useRef } from 'react'
import { Link } from 'react-router-dom'

export function SymbolIcon({ item }: { item: Activity }) {
  return <Mark item={item} />
}
export function Hero({
  locked,
  cards,
  pausedTimers,
  start,
  active,
  seconds,
  step,
  next,
  paused,
  pause,
  stop,
}: {
  locked: boolean
  cards: readonly (Activity & { reason?: string })[]
  pausedTimers: Timer[]
  start: (a: Activity) => void
  active?: Activity
  seconds: number
  step?: PomodoroPosition
  next: () => void
  paused: boolean
  pause: () => void
  stop: () => void
}) {
  const [index, setIndex] = useState(0)
  const editing = useEditing()
  const touch = useRef(0)
  if (!active && !cards.length)
    return (
      <section className="hero">
        <div className="flex items-center gap-2 font-semibold text-sm text-accent">
          <Clock3 size={18} /> Таймер
        </div>
        <h2>Чем займётесь?</h2>
        <p className="meta max-w-sm">
          {editing
            ? 'Добавьте занятие или задачу, чтобы начать учёт времени.'
            : 'Чтобы добавить занятие или задачу для таймера, включите редактирование.'}
        </p>
        <div className="flex gap-3 flex-wrap mt-6">
          {editing && (
            <Link className="primary" to="/activities?new=1">
              <Plus size={18} />
              Добавить занятие
            </Link>
          )}
          <Link className="secondary" to="/tasks">
            К задачам
          </Link>
        </div>
      </section>
    )
  const current = cards.length ? index % cards.length : 0
  const item = active ?? cards[current]
  const fraction = step?.current.minutes ? step.elapsedMs / (step.current.minutes * 60000) : 0
  const move = (delta: number) =>
    cards.length > 1 && setIndex((current + delta + cards.length) % cards.length)
  return (
    <section
      tabIndex={0}
      onKeyDown={(e) => {
        if (!active && ['ArrowLeft', 'ArrowRight'].includes(e.key)) move(e.key === 'ArrowLeft' ? -1 : 1)
      }}
      className="hero"
      aria-label={step ? 'Помодоро' : 'Рекомендации'}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const dx = touch.current - e.changedTouches[0].clientX
        if (!active && Math.abs(dx) > 50) move(Math.sign(dx))
      }}
    >
      <div className="flex items-center gap-2 font-semibold text-sm text-accent">
        {step ? <Clock3 size={18} /> : <Sparkles size={18} />}
        {step ? (
          <span>
            {paused ? 'На паузе' : 'Помодоро'} · Круг {step.round} из {step.repeats} · Шаг {step.number}{' '}
            из {step.size}
          </span>
        ) : active ? (
          paused ? (
            'На паузе'
          ) : (
            'Сейчас в работе'
          )
        ) : (
          'Рекомендуем сейчас'
        )}
      </div>
      <h2 aria-live="polite">{step?.current.title ?? item.title}</h2>
      <div className="meta flex flex-wrap items-center gap-2">
        <SymbolIcon item={item} />
        {step ? item.title : groupOf(item).name}
        {!step && item.subject && <> · {item.subject}</>}
        <i />
        <Clock3 size={15} />
        {step ? timeLabel(step.current) : timerLabel(item)}
      </div>
      {step && (
        <div className="mt-4 max-w-md">
          <div className="h-1 overflow-hidden rounded-full bg-[var(--line)]">
            <div
              className="h-full rounded-full bg-accent"
              style={{ width: Math.min(1, (step.index + fraction) / step.total) * 100 + '%' }}
            />
          </div>
          <div className="meta mt-2">
            {step.next ? 'Затем — ' + step.next.title + ' · ' + timeLabel(step.next) : 'Последний шаг'}
          </div>
        </div>
      )}
      {!active && cards[current].reason && <div className="text-xs mt-2">{cards[current].reason}</div>}
      <div className={'flex items-center gap-3 mt-6' + (step ? ' flex-wrap' : '')}>
        {active ? (
          <>
            <strong className="text-xl tabular-nums">
              {timerClock(step ? Math.floor(step.elapsedMs / 1000) : seconds)}
            </strong>
            <button
              className="round"
              disabled={locked && paused}
              onClick={pause}
              aria-label={paused ? 'Продолжить' : 'Пауза'}
            >
              {paused ? <Play /> : <Pause />}
            </button>
            <button
              className="round"
              onClick={stop}
              aria-label="Остановить"
              title={step ? 'Завершить всё помодоро' : 'Остановить'}
            >
              <Square />
            </button>
            {step && (
              <button className="primary" disabled={locked && !!step.next} onClick={next}>
                {step.next ? 'Далее' : 'Завершить'}
                {step.next && <ArrowRight size={16} />}
              </button>
            )}
          </>
        ) : (
          <>
            <button className="primary mr-3" disabled={locked} onClick={() => start(item)}>
              <Play size={16} fill="currentColor" />
              {pausedTimers.some((t) => sameActivity(t.activity, item)) ? 'Продолжить' : 'Начать'}
            </button>
            {cards.length > 1 && (
              <>
                <button aria-label="Предыдущая рекомендация" className="round" onClick={() => move(-1)}>
                  <ChevronLeft />
                </button>
                <div className="flex gap-1.5">
                  {cards.map((a, i) => (
                    <span
                      key={a.taskId || a.title}
                      className={'dot ' + (current === i ? 'selected' : '')}
                    />
                  ))}
                </div>
                <button aria-label="Следующая рекомендация" className="round" onClick={() => move(1)}>
                  <ChevronRight />
                </button>
              </>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function Sparkline({ values, id }: { values: number[]; id: number }) {
  if (values.length < 2) return null
  const pts = values.map((n, i) => [(i * 70) / (values.length - 1), 34 - n * 3.1])
  const curve = pts
    .slice(1)
    .reduce(
      (path, [x, y], i) =>
        path + ' C' + (x - 5) + ' ' + pts[i][1] + ' ' + (x - 5) + ' ' + y + ' ' + x + ' ' + y,
      'M0 ' + pts[0][1],
    )
  return (
    <svg viewBox="0 0 70 35" className="sparkline" aria-hidden="true">
      <defs>
        <linearGradient id={'g' + id} x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".23" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={curve + ' V35H0Z'} fill={'url(#g' + id + ')'} />
      <path d={curve} stroke="currentColor" fill="none" strokeLinecap="round" strokeWidth="2" />
    </svg>
  )
}

export function StateCards({ data, run }: { data: Journal; run: (t: Template) => void }) {
  const editing = useEditing()
  const fields = measurements(data)
  return (
    <section className="state">
      <div className="heading">
        <h2>Мои метрики</h2>
        {fields.length ? (
          <Link className="link" to="/metrics">
            <Pencil size={15} />
            Записать замер
          </Link>
        ) : editing ? (
          <Link className="link" to="/metrics?view=manage">
            <Plus size={15} />
            Управление метриками
          </Link>
        ) : (
          <Link className="link" to="/metrics">
            К замерам
          </Link>
        )}
      </div>
      {fields.length > 0 && (
        <div className="metrics">
          {fields.map(({ key, field, samples, form, scaled }, i) => {
            const value = samples.at(-1)?.value
            const color = field.color ?? 'var(--accent)'
            return (
              <button key={key} className="panel metric" onClick={() => run(form)}>
                <div>
                  <small>{form.name}</small>
                  <div className="flex items-center gap-2">
                    <Mark item={field} />
                    {field.name}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 items-end justify-between">
                  <span>
                    <b>{value ?? '–'}</b> {scaled ? '/ 10' : field.unit}
                  </span>
                  {scaled && (
                    <span style={{ color }}>
                      <Sparkline
                        values={samples
                          .map((s) => s.value)
                          .filter((n) => typeof n === 'number')
                          .slice(-8)}
                        id={i}
                      />
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function Timeline({
  entries,
  edit,
  preview = false,
}: {
  entries: Entry[]
  edit: (e: Entry) => void
  preview?: boolean
}) {
  const [filter, setFilter] = useState(false)
  const [group, setGroup] = useState<string[]>([])
  const rows = entries.filter((e) => matchesGroups(e.activity, group)).sort((a, b) => b.start - a.start)
  return (
    <section className="panel box">
      <div className="heading">
        <h2>Лента дня</h2>
        {preview ? (
          <Link className="link" to="/activities">
            Все записи <ArrowRight size={16} />
          </Link>
        ) : (
          <button className="link" onClick={() => setFilter(!filter)}>
            <ListFilter size={16} />
            Фильтр {group.length || ''}
          </button>
        )}
      </div>
      {filter && (
        <MultiSelect
          label="Группы"
          values={group}
          change={setGroup}
          options={Array.from(
            new Map(
              entries.flatMap((e) =>
                memberships(e.activity).map((g) => [g.id, { id: g.id, label: g.name }]),
              ),
            ).values(),
          )}
        />
      )}
      {rows.slice(0, preview ? 4 : undefined).map((e) => {
        const g = groupOf(e.activity)
        const parts = spans(e)
        const range = [parts[0][0], parts.at(-1)![1]]
          .map((ms) => new Date(ms).toTimeString().slice(0, 5))
          .join(' – ')
        return (
          <button className="entry" key={e.id} onClick={() => edit(e)}>
            <span className="symbol" style={{ color: e.activity.color ?? g.color }}>
              <SymbolIcon item={e.activity} />
            </span>
            <span className="grow">
              <b>{e.activity.title}</b>
              <small>
                {memberships(e.activity)
                  .map((g) => g.name)
                  .join(' · ')}
                <span className="mobile-time"> · {range}</span>
              </small>
            </span>
            <span className="times">{range}</span>
            <span className="w-21 text-right">{duration(e.duration)}</span>
          </button>
        )
      })}
      {!rows.length && <p>Нет записей за этот день</p>}
    </section>
  )
}

export function Breakdown({ entries }: { entries: Entry[] }) {
  const stats = distribution(entries)
  const total = stats.reduce((n, g) => n + g.minutes, 0)
  let offset = 0
  return (
    <section className="panel box">
      <div className="heading">
        <h2>Распределение времени</h2>
      </div>
      {stats.length ? (
        <div className="chart">
          <div className="donut">
            <svg viewBox="0 0 120 120" className="-rotate-90" aria-hidden="true">
              {stats.map((g) => {
                const size = (g.minutes / total) * 100
                const segment = (
                  <circle
                    key={g.name}
                    cx="60"
                    cy="60"
                    r="52"
                    pathLength="100"
                    fill="none"
                    stroke={g.color}
                    strokeWidth="12"
                    strokeDasharray={
                      Math.max(0.05, size - (stats.length > 1 ? Math.min(size / 3, 0.85) : 0)) + ' 100'
                    }
                    strokeDashoffset={-offset}
                  />
                )
                offset += size
                return segment
              })}
            </svg>
            <div>
              <b>{duration(total)}</b>
              <small>Всего</small>
            </div>
          </div>
          <div className="grow">
            {stats.map((g) => (
              <div className="legend" key={g.name}>
                <span style={{ background: g.color }} />
                {g.name}
                <b>{duration(g.minutes)}</b>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="py-6">Пока нет записей за этот период</p>
      )}
    </section>
  )
}
