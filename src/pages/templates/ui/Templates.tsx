import { ArrowRight, Check, Plus } from 'lucide-react'
import { useState } from 'react'
import { useEditing } from '@/shared/lib/editing'
import { Link } from 'react-router-dom'
import {
  addPreset,
  upgradePreset,
  exerciseDescriptions,
  presets,
  latest,
  update,
  type Template,
  type Journal,
} from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'
import './templates.css'
import { Hint } from '@/shared/ui/Hint'

export function Templates({ data }: { data: Journal }) {
  const editing = useEditing()
  const sets = latest(data.templates)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')

  async function add(preset: (typeof presets)[number], saved?: Template) {
    if (
      saved &&
      !confirm(
        'Создать новую версию «' +
          saved.name +
          '» с полями шаблона? Текущие поля и их настройки будут заменены, привязки изменённых шкал для рекомендаций сбросятся. Прошлые замеры и версии сохранятся.',
      )
    )
      return
    setPending(preset.id)
    setError('')
    try {
      await update((d) => (saved ? upgradePreset(d, preset, saved) : addPreset(d, preset)))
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
          <Hint
            short="Шаблон — готовый набор метрик."
            detailed="Выберите готовый набор. После добавления в метрики можно изменить название и поля."
          />
        ) : (
          <p>Чтобы добавить шаблон в свои метрики, включите редактирование.</p>
        )}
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
                    <dd>
                      {field.exercise
                        ? 'Задание'
                        : field.kind === 'Тест'
                          ? 'Тест · ' + field.questions.length
                          : field.unit || field.kind}
                    </dd>
                  </div>
                ))}
              </dl>
              <details className="preset-preview">
                <summary>Как считаются баллы</summary>
                {preset.fields
                  .filter((f) => f.kind === 'Тест')
                  .map((f) => (
                    <div key={f.name} className="my-3">
                      <b>{f.name} · 0–10</b>
                      {f.exercise && <small>{exerciseDescriptions[f.exercise]}</small>}
                      {f.questions.map((q, i) => (
                        <div key={i} className="mt-2">
                          {q.text}
                          <small>
                            {q.options.map((o) => o.label + ' (' + o.score + ')').join(' · ')}
                          </small>
                        </div>
                      ))}
                    </div>
                  ))}
              </details>
              {saved && editing && !saved.presetRevision && (
                <button className="secondary" disabled={!!pending} onClick={() => add(preset, saved)}>
                  Обновить до версии с тестами
                </button>
              )}
              {error === preset.id && (
                <p role="alert">Не удалось сохранить набор. Проверьте его текущую версию.</p>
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
