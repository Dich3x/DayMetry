import { factors } from '../model/rank'
import { type Journal, update, measurements } from '@/entities/journal'
export function Preferences({ data }: { data: Journal }) {
  const fields = measurements(data).filter((m) => m.scaled)
  const roles = ['energy', 'focus', 'motivation'] as const
  return (
    <details className="panel box">
      <summary>Настроить рекомендации</summary>
      <form
        className="stack mt-4"
        onSubmit={async (e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const details = e.currentTarget.closest('details')!
          await update((d) => {
            d.available = Number(fd.get('available'))
            d.weights = factors.map((k, i) => (fd.has(k) ? Number(fd.get(k)) : d.weights[i]))
            d.signals = Object.fromEntries(
              roles.filter((key) => fd.get(key)).map((key) => [key, fd.get(key)]),
            )
          })
          details.open = false
        }}
      >
        <label>
          Доступно минут (пусто — по календарю)
          <input name="available" type="number" min="1" defaultValue={data.available || ''} />
        </label>
        {fields.length > 0 && (
          <>
            <small>Выберите шкалы или тесты, которые учитывать в рекомендациях.</small>
            <div className="fields">
              {roles.map((role, i) => (
                <label key={role}>
                  {factors[4 + i]}
                  <select name={role} defaultValue={data.signals[role] ?? ''}>
                    <option value="">Не учитывать</option>
                    {fields.map(({ key, form, field }) => (
                      <option key={key} value={key}>
                        {form.name} · {field.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </>
        )}
        <small>Значимость факторов от 0 до 5. Ноль отключает фактор.</small>
        <div className="fields">
          {factors.map(
            (key, i) =>
              (fields.length > 0 || i < 4 || i > 6) && (
                <label key={key}>
                  {key}
                  <input
                    required
                    type="number"
                    min="0"
                    max="5"
                    name={key}
                    defaultValue={data.weights[i]}
                  />
                </label>
              ),
          )}
        </div>
        <button className="primary">Обновить рекомендации</button>
      </form>
    </details>
  )
}
