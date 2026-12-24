import './pickers.css'
export type Option = { id: string; label: string }
export function toggleOption(values: string[], id: string) {
  return values.includes(id) ? values.filter((v) => v !== id) : [...values, id]
}
export function MultiSelect({
  label,
  options,
  values,
  change,
}: {
  label: string
  options: Option[]
  values: string[]
  change: (values: string[]) => void
}) {
  return (
    <details className="multi">
      <summary>
        {label} · {values.length ? values.length : 'Все'}
      </summary>
      <div role="group" aria-label={label}>
        {options.map((o) => (
          <label key={o.id}>
            <input
              type="checkbox"
              checked={values.includes(o.id)}
              onChange={() => change(toggleOption(values, o.id))}
            />
            {o.label}
          </label>
        ))}
        {!options.length && <small>Пока нет вариантов</small>}
        {values.length > 0 && (
          <button type="button" className="link" onClick={() => change([])}>
            Сбросить
          </button>
        )}
      </div>
    </details>
  )
}
