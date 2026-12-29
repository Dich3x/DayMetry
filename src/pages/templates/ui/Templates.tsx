import { ArrowRight, Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { useEditing } from '@/shared/lib/editing'
import { Link } from 'react-router-dom'
import { addPreset, presets, latest, update, type Journal } from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'
import './templates.css'
import { Hint } from '@/shared/ui/Hint'

export function Templates({ data }: { data: Journal }) {
  const editing = useEditing()
  const sets = latest(data.templates)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')

  async function add(preset: (typeof presets)[number]) {
    setPending(preset.id)
    setError('')
    try {
      await update((d) => addPreset(d, preset))
    } catch {
      setError(preset.id)
    } finally {
      setPending('')
    }
  }

  return (
    <div className="stack">
      <div className="preset-intro">
        {editing ? (
          <Hint short="Шаблон — готовый набор метрик." detailed="Выберите готовый набор. После добавления в метрики можно изменить название и поля." />
        ) : <p>Чтобы добавить шаблон в свои метрики, включите редактирование.</p>}
        {editing && (
          <Link className="link" to="/metrics?view=manage">
            Настройка метрик <ArrowRight size={16} />
          </Link>
        )}
      </div>
      <div className="preset-grid">
        {presets.map((preset) => {
          const saved = sets.find((t) => t.presetId === preset.id)
          const title = 'preset-' + preset.id
          return (
            <article key={preset.id} className="panel box preset" aria-labelledby={title}>
              <div className="flex items-center gap-3">
                <span className="preset-icon" style={{ color: preset.color }}>
                  <Mark item={preset} size={22} />
                </span>
                <h2 id={title}>{preset.name}</h2>
              </div>
              <p>{preset.description}</p>
              <dl>
                {preset.fields.map((field) => (
                  <div key={field.name}>
                    <dt>{field.name}</dt>
                    <dd>{field.kind === 'Шкала' ? '0–10' : field.unit || field.kind}</dd>
                  </div>
                ))}
              </dl>
              {error === preset.id && (
                <p role="alert">Не удалось добавить набор. Попробуйте ещё раз.</p>
              )}
              {saved ? (
                <div className="preset-saved">
                  <span role="status">
                    <Check size={17} />В метриках
                  </span>
                  <Link
                    className="link"
                    to={
                      editing ? '/metrics?view=manage&set=' + encodeURIComponent(saved.id) : '/metrics'
                    }
                  >
                    Открыть <ArrowRight size={16} />
                  </Link>
                </div>
              ) : (
                editing && (
                  <button className="secondary" disabled={!!pending} onClick={() => add(preset)}>
                    <Plus size={17} />
                    {pending === preset.id ? 'Добавляем…' : 'Добавить в метрики'}
                  </button>
                )
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
