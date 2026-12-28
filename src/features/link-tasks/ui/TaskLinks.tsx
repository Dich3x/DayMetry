import { unfinished, type Journal } from '@/entities/journal'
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
  const timed = new Set(unfinished(data).map((timer) => timer.activity.taskId))
  return (
    <details>
      <summary>Связанные задачи · {Object.keys(initial).length}</summary>
      {data.tasks.map((t) => (
        <label key={t.id} className="block my-3">
          {t.title}
          <select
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
            <option disabled={timed.has(t.id)}>Готово</option>
          </select>
          {timed.has(t.id) && <small>Завершить задачу с таймером можно в списке задач.</small>}
        </label>
      ))}
    </details>
  )
}
export function applyLinks(d: Journal, id: string, links: Record<string, string>) {
  const row = d.entries.find((e) => e.id === id)!
  row.links = { ...links }
  const timed = new Set(unfinished(d).map((timer) => timer.activity.taskId))
  for (const t of d.tasks) {
    if (links[t.id] !== 'Готово') continue
    if (timed.has(t.id)) row.links[t.id] = 'В работе'
    else t.status = 'Готово'
  }
}
