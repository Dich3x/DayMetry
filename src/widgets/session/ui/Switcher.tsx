import {
  activityFor,
  blocked,
  sameActivity,
  timerLabel,
  unfinished,
  type Activity,
  type Journal,
} from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'

function Choice({ item }: { item: Activity }) {
  return (
    <>
      <Mark item={item} />
      <span className="min-w-0 text-left [overflow-wrap:anywhere]">
        <b>{item.title}</b>
        <small>{[item.subject, timerLabel(item)].filter(Boolean).join(' · ')}</small>
      </span>
    </>
  )
}

export function Switcher({ data, start }: { data: Journal; start: (a: Activity | string) => void }) {
  const open = unfinished(data)
  const tasks = data.tasks.filter(
    (t) => !blocked(data, t) && !open.some((s) => s.activity.taskId === t.id),
  )
  const catalog = data.catalog.filter((a) => !open.some((s) => sameActivity(s.activity, a)))
  return (
    <div className="stack">
      <small>
        Текущее занятие останется на паузе. Его можно продолжить или завершить на экране «Сегодня».
      </small>
      {!!data.pausedTimers.length && (
        <section>
          <h3>На паузе</h3>
          {data.pausedTimers.map((t) => (
            <button key={t.id} className="entry" onClick={() => start(t.id)}>
              <Choice item={t.activity} />
            </button>
          ))}
        </section>
      )}
      {!!tasks.length && (
        <section>
          <h3>Задачи</h3>
          {tasks.map((t) => {
            const item = activityFor(data, t)
            return (
              <button className="entry" key={t.id} onClick={() => start(item)}>
                <Choice item={item} />
              </button>
            )
          })}
        </section>
      )}
      {catalog.length > 0 && (
        <section>
          <h3>Занятия</h3>
          {catalog.map((a) => (
            <button className="entry" key={a.title} onClick={() => start(a)}>
              <Choice item={a} />
            </button>
          ))}
        </section>
      )}
    </div>
  )
}
