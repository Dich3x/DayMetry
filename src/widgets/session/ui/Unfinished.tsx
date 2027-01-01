import './session-ui.css'
import { Pause, Play, Square } from 'lucide-react'
import {
  currentStep,
  elapsed,
  groupOf,
  timerClock,
  timerStart,
  today,
  unfinished,
  type Journal,
} from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'
import type { useTimer } from './Sessions'

export function Unfinished({ data, timer }: { data: Journal; timer: ReturnType<typeof useTimer> }) {
  const rows = unfinished(data)
  if (!rows.length) return null
  const date = today()
  const groups = [
    { title: 'Начатые сегодня', earlier: false },
    { title: 'Начатые ранее', earlier: true },
  ]
  return groups.map(({ title, earlier }) => {
    const items = rows.filter((t) => (today(new Date(timerStart(t))) !== date) === earlier)
    if (!items.length) return null
    return (
      <section key={title} aria-label={title} className="panel box unfinished-list mt-4">
        <h2 className="flex items-center gap-2">
          {title}
          <span className="rounded-full bg-[var(--tint)] px-2 py-0.5 text-xs text-accent">
            {items.length}
          </span>
        </h2>
        <ul className="mt-1 divide-y divide-[var(--line)]">
          {items.map((t) => {
            const a = t.activity
            const current = t.id === (data.timer ?? data.activityTimer)?.id
            const step = current ? timer.step : currentStep(t, Date.now())
            const running = t.intervals.at(-1)?.[1] === null
            const available = a.taskId
              ? timer.options.has(a.taskId)
              : t.standalone && data.catalog.some((item) => item.id === a.id)
            const start = new Date(timerStart(t))
            const seconds = current ? timer.seconds : Math.floor(elapsed(t, Date.now()) / 1000)
            const action = running ? 'Приостановить' : 'Продолжить'
            const stop = a.taskId ? 'Остановить таймер' : 'Завершить'
            return (
              <li
                key={t.id}
                className={`unfinished-row ${running ? 'is-running' : 'is-paused'} flex items-center gap-2 py-3 last:pb-0 sm:gap-4`}
              >
                <span className="symbol" style={{ color: a.color ?? groupOf(a).color }}>
                  <Mark item={a} />
                </span>
                <div className="min-w-0 grow [overflow-wrap:anywhere]">
                  <b>{a.title}</b>
                  {step && (
                    <small>
                      {step.current.title} · Круг {step.round}/{step.repeats}
                    </small>
                  )}
                  <small>
                    {a.taskId ? 'Задача · ' : 'Занятие · '}
                    <span className="unfinished-status">{running ? 'Идёт' : 'На паузе'}</span>
                    {' · '}
                    {earlier &&
                      start.toLocaleDateString('ru', { day: 'numeric', month: 'short' }) + ' '}
                    {start.toTimeString().slice(0, 5)}
                    {a.subject && ' · ' + a.subject}
                  </small>
                  {!running && !available && (
                    <small>Запуск недоступен. Можно сохранить время.</small>
                  )}
                </div>
                <span className="unfinished-clock font-medium tabular-nums">
                  {step && <small>Всего</small>}
                  {timerClock(seconds)}
                </span>
                <div className="flex shrink-0 items-center gap-1 sm:gap-4">
                  {(running || available) && (
                    <button
                      className="link size-10 sm:w-32"
                      title={action}
                      aria-label={action + ' ' + a.title}
                      disabled={timer.locked && !running}
                      onClick={() => (running ? timer.pauseTimer(t.id) : timer.start(t.id))}
                    >
                      {running ? <Pause size={17} /> : <Play size={17} />}
                      <span className="hidden sm:inline">{action}</span>
                    </button>
                  )}
                  <button
                    className="link size-10 sm:w-auto"
                    title={stop}
                    aria-label={stop + ' ' + a.title}
                    onClick={() => timer.end(t.id)}
                  >
                    <Square size={16} />
                    <span className="hidden sm:inline">{stop}</span>
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    )
  })
}
