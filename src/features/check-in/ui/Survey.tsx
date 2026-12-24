import { Mark } from '@/shared/ui/AppearancePicker'
import { useState } from 'react'
import { score, type Template, type Observation, type Journal, metrics } from '@/entities/journal'

export function commitSurvey(d: Journal, o: Observation) {
  d.observations.push(o)
  metrics.forEach((m, i) => {
    const v = o.results[m.label]
    if (typeof v === 'number' && v >= 0 && v <= 10) d.values[i] = v
  })
}

export function Survey({
  form,
  event,
  done,
  quick = false,
}: {
  form: Template
  event: string
  done: (answer: Observation) => void
  quick?: boolean
}) {
  const [fast, toggle] = useState(quick)
  const [error, warn] = useState('')
  function submit(data?: FormData) {
    const o: Observation = {
      id: crypto.randomUUID(),
      event,
      at: Date.now(),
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
        return warn('Укажите хотя бы одну оценку или пропустите опрос.')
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
      <div className="flex gap-2">
        <button type="button" className={fast ? 'primary' : 'secondary'} onClick={() => toggle(true)}>
          Быстро
        </button>
        <button type="button" className={!fast ? 'primary' : 'secondary'} onClick={() => toggle(false)}>
          Полный опрос
        </button>
      </div>
      {form.fields.map((f, i) => {
        const name = String(i)
        if (f.kind === 'Вычисление') return null
        if (f.kind === 'Тест' && !fast)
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
                      <input type="radio" required name={i + '-' + j} value={k} />
                      {a.label} ({a.score > 0 ? '+' : ''}
                      {a.score})
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
          )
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
                  <input type="checkbox" name={name} value={x} />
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
              <select name={name}>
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
      <button className="primary">Сохранить</button>
      <button
        type="button"
        className="link"
        onClick={() => {
          if (confirm('Пропустить опрос? Оценки останутся пустыми.')) submit()
        }}
      >
        Пропустить опрос
      </button>
    </form>
  )
}
