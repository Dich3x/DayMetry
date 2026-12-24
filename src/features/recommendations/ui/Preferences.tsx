import { factors } from '../model/rank'
import { type Journal, update } from '@/entities/journal'
export function Preferences({ data }: { data: Journal }) {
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
            d.weights = factors.map((k) => Number(fd.get(k)))
          })
          details.open = false
        }}
      >
        <label>
          Доступно минут (пусто — по календарю)
          <input name="available" type="number" min="1" defaultValue={data.available || ''} />
        </label>
        <small>Значимость факторов от 0 до 5. Ноль отключает фактор.</small>
        <div className="fields">
          {factors.map((key, i) => (
            <label key={key}>
              {key}
              <input required type="number" min="0" max="5" name={key} defaultValue={data.weights[i]} />
            </label>
          ))}
        </div>
        <button className="primary">Обновить рекомендации</button>
      </form>
    </details>
  )
}
