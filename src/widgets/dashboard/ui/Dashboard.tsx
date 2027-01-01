import './dashboard.css'
import { Hint } from '@/shared/ui/Hint'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { MultiSelect } from '@/shared/ui/MultiSelect'
import {
  memberships,
  matchesGroups,
  type Journal,
  type Template,
  spans,
  duration,
  timerClock,
  timeLabel,
  timerLabel,
  type PomodoroPosition,
  groupOf,
  measurements,
  distribution,
  totalMinutes,
  type Entry,
  type Activity,
} from '@/entities/journal'
import {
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
import { useState } from 'react'
import { Link } from 'react-router-dom'

export function SymbolIcon({ item }: { item: Activity }) {
  return <Mark item={item} />
}
export function Hero({
  locked,
  active,
  seconds,
  step,
  next,
  paused,
  canResume,
  pause,
  stop,
}: {
  locked: boolean
  active: Activity
  seconds: number
  step?: PomodoroPosition
  next: () => void
  paused: boolean
  canResume: boolean
  pause: () => void
  stop: () => void
}) {
  const item = active
  const fraction = step?.current.minutes ? step.elapsedMs / (step.current.minutes * 60000) : 0
  return (
    <section className="hero timer-hero" aria-label={step ? 'Помодоро' : 'Таймер'}>
      <div className="flex items-center gap-2 font-semibold text-sm text-accent">
        {step ? <Clock3 size={18} /> : <Sparkles size={18} />}
        {step ? (
          <span>
            {paused ? 'На паузе' : 'Помодоро'} · Круг {step.round} из {step.repeats} · Шаг {step.number}{' '}
            из {step.size}
          </span>
        ) : paused ? (
          'На паузе'
        ) : (
          'Сейчас в работе'
        )}
      </div>
      <h2 aria-live="polite">{step?.current.title ?? item.title}</h2>
      <div className="meta timer-context">
        <div className="flex flex-wrap items-center gap-2">
          <SymbolIcon item={item} />
          {step ? item.title : groupOf(item).name}
          {item.subject && <span className="timer-subject">{item.subject}</span>}
        </div>
        <div className="flex items-center gap-2">
          <Clock3 size={15} />
          {step ? timeLabel(step.current) : timerLabel(item)}
        </div>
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
      <div className="timer-controls flex items-center gap-3 mt-6 flex-wrap">
        <strong className="timer-clock tabular-nums">
          {timerClock(step ? Math.floor(step.elapsedMs / 1000) : seconds)}
        </strong>
        <button
          className="round"
          disabled={(locked || !canResume) && paused}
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
            Настройка метрик
          </Link>
        ) : (
          <Link className="link" to="/metrics">
            К замерам
          </Link>
        )}
      </div>
      {!fields.length && (
        <Hint short="Добавьте показатели, которые хотите отслеживать каждый день." detailed="Добавьте показатели, которые хотите отслеживать каждый день. Например, энергию или концентрацию. Для этого откройте настройки метрик." />
      )}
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
      {!rows.length && (
        <>
          <p>Нет записей за этот день</p>
          <Hint short="Здесь появятся ваши занятия за сегодня." detailed="Здесь появятся ваши занятия за сегодня. Запустите таймер задачи или добавьте запись вручную, чтобы увидеть историю дня." />
        </>
      )}
    </section>
  )
}

export function Breakdown({ entries }: { entries: Entry[] }) {
  const stats = distribution(entries)
  const total = totalMinutes(entries)
  const groupMinutes = stats.reduce((n, g) => n + g.minutes, 0)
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
                const size = (g.minutes / groupMinutes) * 100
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
            {groupMinutes > total && (
              <small>Время групп пересекается. В общем итоге каждая минута учтена один раз.</small>
            )}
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
        <div className="py-6">
          <p>Пока нет записей за этот период</p>
          <Hint short="После первой записи вы увидите, на что уходит ваше время." detailed="После первой записи вы увидите, на что уходит ваше время. Диаграмма покажет доли времени по группам занятий." />
        </div>
      )}
    </section>
  )
}
