import { type Journal } from '@/entities/journal'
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
            <option>Готово</option>
          </select>
        </label>
      ))}
    </details>
  )
}
export function applyLinks(d: Journal, id: string, links: Record<string, string>) {
  const row = d.entries.find((e) => e.id === id)!
  row.links = links
  for (const t of d.tasks) if (links[t.id] === 'Готово') t.status = 'Готово'
}
