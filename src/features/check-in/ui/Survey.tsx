import { Hint } from '@/shared/ui/Hint'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useState } from 'react'
import { score, local, type Template, type Observation } from '@/entities/journal'

function choicesFor(raw?: string): number[] {
  if (!raw) return []
  try {
    const choices = JSON.parse(raw)
    if (Array.isArray(choices)) return choices
  } catch {
    // Older backups may contain an answer in a different format.
  }
  return []
}

export function Survey({
  form,
  event,
  done,
  quick = false,
  initial,
  cancel,
  submitLabel,
}: {
  form: Template
  event: string
  done: (answer: Observation) => void
  quick?: boolean
  initial?: Observation
  cancel?: () => void
  submitLabel?: string
}) {
  const [fast, toggle] = useState(initial ? initial.method === 'Быстро' : quick)
  const originalTime = initial && local(new Date(initial.at))
  const [time, setTime] = useState(originalTime)
  const [error, warn] = useState('')
  function submit(data?: FormData) {
    const o: Observation = {
      id: initial?.id ?? crypto.randomUUID(),
      session: initial?.session,
      event,
      at: initial ? (time && time !== originalTime ? Date.parse(time) : initial.at) : Date.now(),
      version: form.version,
      method: !data ? 'Пропуск' : fast ? 'Быстро' : 'Тест',
      answers: {},
      results: {},
    }
    try {
      if (data)
        form.fields.forEach((f, i) => {
          const key = String(i)
          if (f.kind === 'Тест' && !fast) {
            const choices = f.questions.map((_, j) => Number(data.get(i + '-' + j) ?? NaN))
            o.answers[key] = JSON.stringify(choices)
            o.results[f.name] = score(f.questions, choices)
          } else if (f.kind === 'Вычисление') {
            const [a, op, b] = f.options
            const x = Number(o.results[a]),
              y = Number(o.results[b])
            if (Number.isFinite(x + y)) o.results[f.name] = op === '+' ? x + y : x - y
          } else {
            const answer = data.getAll(key).join(', ')
            if (answer !== '')
              o.results[f.name] = ['Тест', 'Шкала', 'Число', 'Длительность'].includes(f.kind)
                ? Number(answer)
                : answer
          }
        })
      if (data && !Object.keys(o.results).length)
        return warn(
          cancel ? 'Укажите хотя бы одну оценку.' : 'Укажите хотя бы одну оценку или пропустите опрос.',
        )
      done(o)
    } catch {
      warn('Ответьте на все вопросы теста.')
    }
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        submit(new FormData(e.currentTarget))
      }}
    >
      {initial && (
        <label>
          Дата и время замера
          <input
            required
            type="datetime-local"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
      )}
      <div className="flex gap-2">
        <button type="button" className={fast ? 'primary' : 'secondary'} onClick={() => toggle(true)}>
          Быстро
        </button>
        <button type="button" className={!fast ? 'primary' : 'secondary'} onClick={() => toggle(false)}>
          Полный опрос
        </button>
      </div>
      {form.fields.some((f) => f.kind === 'Тест') && (
        <Hint short="В быстром режиме оцените тестовые метрики напрямую." detailed="В быстром режиме оцените тестовые метрики напрямую, например по шкале от 0 до 10. Полный опрос задаст вопросы теста и рассчитает итоговую оценку по ответам." />
      )}
      {form.fields.map((f, i) => {
        const name = String(i)
        const value = initial?.results[f.name]
        if (f.kind === 'Вычисление') return null
        if (f.kind === 'Тест' && !fast) {
          const choices = choicesFor(initial?.answers[name])
          return (
            <div className="stack" key={i}>
              <h3>
                <span className="inline-flex items-center gap-2">
                  <Mark item={f} size={16} />
                  {f.name}
                </span>
              </h3>
              {f.questions.map((q, j) => (
                <fieldset key={j}>
                  <legend>{q.text}</legend>
                  {q.options.map((a, k) => (
                    <label className="choice" key={k}>
                      <input
                        type="radio"
                        required
                        name={i + '-' + j}
                        value={k}
                        defaultChecked={choices[j] === k}
                      />
                      {a.label} ({a.score > 0 ? '+' : ''}
                      {a.score})
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          )
        }
        if (f.kind === 'Несколько вариантов')
          return (
            <fieldset key={i}>
              <legend>
                <span className="inline-flex items-center gap-2">
                  <Mark item={f} size={16} />
                  {f.name}
                </span>
              </legend>
              {f.options.map((x) => (
                <label className="choice" key={x}>
                  <input
                    type="checkbox"
                    name={name}
                    value={x}
                    defaultChecked={String(value ?? '')
                      .split(', ')
                      .includes(x)}
                  />
                  {x}
                </label>
              ))}
            </fieldset>
          )
        if (f.kind === 'Один вариант' || f.kind === 'Да / нет')
          return (
            <label key={i}>
              <span className="inline-flex items-center gap-2">
                <Mark item={f} size={16} />
                {f.name}
              </span>
              <select name={name} defaultValue={value ?? ''}>
                <option value="">Не выбрано</option>
                {(f.kind === 'Да / нет' ? ['Да', 'Нет'] : f.options).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          )
        const scale = ['Тест', 'Шкала'].includes(f.kind)
        return (
          <label key={i} className={scale ? 'flex justify-between items-center' : ''}>
            <span className="inline-flex items-center gap-2">
              <Mark item={f} size={16} />
              {f.name}
            </span>{' '}
            {f.unit}
            <input
              name={name}
              defaultValue={value ?? ''}
              type={f.kind === 'Время' ? 'time' : f.kind === 'Текст' ? 'text' : 'number'}
              step={f.kind === 'Время' ? 60 : 'any'}
              min={scale || f.kind === 'Длительность' ? 0 : undefined}
              max={scale ? 10 : undefined}
              placeholder={scale ? '0–10' : ''}
            />
          </label>
        )
      })}
      {error && <p role="alert">{error}</p>}
      <button className="primary">
        {submitLabel ?? (initial ? 'Сохранить изменения' : 'Сохранить')}
      </button>
      <button
        type="button"
        className="link"
        onClick={() => {
          if (cancel) return cancel()
          if (
            confirm(
              initial
                ? 'Пометить замер как пропущенный? Сохранённые ответы будут удалены.'
                : 'Пропустить опрос? Оценки останутся пустыми.',
            )
          )
            submit()
        }}
      >
        {cancel ? 'Отмена' : 'Пропустить опрос'}
      </button>
    </form>
  )
}
