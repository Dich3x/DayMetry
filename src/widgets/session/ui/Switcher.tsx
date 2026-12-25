import { activityFor, blocked, type Activity, type Journal } from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'
export function Switcher({ data, start }: { data: Journal; start: (a: Activity) => void }) {
  const tasks = data.tasks.filter((t) => !blocked(data, t) && t.id !== data.timer?.activity.taskId)
  return (
    <div className="stack">
      <small>
        {data.timer?.activity.template
          ? 'Текущий таймер остановится. Следующий запустится после опроса или подтверждения пропуска.'
          : 'При выборе нового занятия текущая запись сохранится, и запустится следующий таймер.'}
      </small>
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
      {data.catalog.length > 0 && (
        <section>
          <h3>Занятия</h3>
          {data.catalog.map((a) => (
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
