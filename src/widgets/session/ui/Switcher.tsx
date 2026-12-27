import {
  activityFor,
  blocked,
  sameActivity,
  unfinished,
  type Activity,
  type Journal,
} from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'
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
              <Mark item={t.activity} />
              {t.activity.title}
              <small>{t.activity.subject}</small>
            </button>
          ))}
        </section>
      )}
      {!!tasks.length && (
        <section>
          <h3>Задачи</h3>
          {tasks.map((t) => (
            <button className="entry" key={t.id} onClick={() => start(activityFor(data, t))}>
              <Mark item={t} />
              {t.title}
              <small>{data.projects.find((p) => p.id === t.project)?.name}</small>
            </button>
          ))}
        </section>
      )}
      {catalog.length > 0 && (
        <section>
          <h3>Занятия</h3>
          {catalog.map((a) => (
            <button className="entry" key={a.title} onClick={() => start(a)}>
              <Mark item={a} />
              {a.title}
            </button>
          ))}
        </section>
      )}
    </div>
  )
}
