import {
  tasksForCompletion,
  completionReason,
  requiredWork,
  unfinished,
  type Journal,
} from '@/entities/journal'

function linkRestrictions(data: Journal) {
  const { parents } = requiredWork(tasksForCompletion(data))
  const timed = new Set(unfinished(data).map((timer) => timer.activity.taskId))
  return (id: string) =>
    timed.has(id)
      ? 'Завершить задачу с таймером можно в списке задач.'
      : completionReason(parents.get(id))
}

export function TaskLinks({
  data,
  initial,
  change,
}: {
  data: Journal
  initial: Record<string, string>
  change: (value: Record<string, string>) => void
}) {
  if (!data.tasks.length) return null
  const restriction = linkRestrictions(data)
  return (
    <details>
      <summary>Связанные задачи · {Object.keys(initial).length}</summary>
      {data.tasks.map((t) => {
        const reason = restriction(t.id)
        return (
          <label key={t.id} className="block my-3">
            {t.title}
            <select
              aria-label={t.title}
              aria-description={reason}
              value={initial[t.id] || ''}
              onChange={(e) => {
                const copy = { ...initial }
                if (e.target.value) copy[t.id] = e.target.value
                else delete copy[t.id]
                change(copy)
              }}
            >
              <option value="">Не отмечена</option>
              <option>В работе</option>
              <option disabled={!!reason}>Готово</option>
            </select>
            {reason && <small>{reason}</small>}
          </label>
        )
      })}
    </details>
  )
}
export function applyLinks(d: Journal, id: string, links: Record<string, string>) {
  const row = d.entries.find((e) => e.id === id)!
  row.links = { ...links }
  const restriction = linkRestrictions(d)
  for (const t of d.tasks) {
    if (links[t.id] !== 'Готово') continue
    if (restriction(t.id)) row.links[t.id] = 'В работе'
    else t.status = 'Готово'
  }
}
