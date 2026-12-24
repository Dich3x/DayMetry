import { QuestionEditor, newQuestion } from './Questions'
import { useState } from 'react'
import {
  latest,
  score,
  kinds,
  template,
  makeField,
  type Template,
  type Observation,
  type Field,
} from './survey'
import { update, type Journal } from './db'
import { metrics } from './demo'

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
              <h3>{f.name}</h3>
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
              <legend>{f.name}</legend>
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
              {f.name}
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
            {f.name} {f.unit}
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

function editQuestions(f: Field) {
  return f.questions
    .map((q) => [q.text, ...q.options.map((o) => o.label + '=' + o.score)].join(' | '))
    .join('\n')
}
export function Builder({ data, run }: { data: Journal; run: (t: Template) => void }) {
  const [id, choose] = useState('state')
  const versions = data.templates.filter((t) => t.id === id)
  const current = versions.at(-1) ?? data.templates[0]
  const [draft, set] = useState<Template>()

  const [error, warn] = useState('')
  const change = (i: number, patch: Partial<Field>) =>
    set({ ...draft!, fields: draft!.fields.map((f, j) => (i === j ? { ...f, ...patch } : f)) })
  if (!current) return null
  if (!draft && !versions.length) return <p>Открываем версию…</p>
  if (!draft)
    return (
      <div className="stack">
        <section className="panel box stack">
          <div className="heading">
            <h2>Шаблоны</h2>
            <button
              className="link"
              onClick={() => set({ ...current, id: crypto.randomUUID(), name: '', fields: [] })}
            >
              + Новый шаблон
            </button>
          </div>
          <select aria-label="Шаблон" value={id} onChange={(e) => choose(e.target.value)}>
            {latest(data.templates).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <p>{current.fields.map((f) => f.name).join(' · ')}</p>
          <div className="flex gap-3 flex-wrap">
            <button className="primary" onClick={() => run(current)}>
              Пройти опрос
            </button>
            <button className="secondary" onClick={() => set(current)}>
              Изменить
            </button>
            <button
              className="link"
              onClick={() =>
                set({ ...current, id: crypto.randomUUID(), name: current.name + ' — копия' })
              }
            >
              Создать копию
            </button>
          </div>
        </section>
        <section className="panel box stack">
          <h2>История версий</h2>
          {versions
            .slice()
            .reverse()
            .map((t) => (
              <details key={t.version}>
                <summary>
                  {t.date ? new Date(t.date).toLocaleString('ru') : ''} {t.comment}
                </summary>
                {t.fields.map((f) => (
                  <p className="whitespace-pre-line my-3" key={f.name}>
                    <b>{f.name}</b> · {f.kind}{' '}
                    {JSON.stringify(f) !== JSON.stringify(current.fields.find((x) => x.name === f.name))
                      ? '· отличается от текущей'
                      : ''}
                    <br />
                    {editQuestions(f)} {f.options.join(', ')}
                  </p>
                ))}
                {current !== t && (
                  <button
                    className="link"
                    onClick={() =>
                      update((d) =>
                        d.templates.push({
                          ...t,
                          parent: current.version,
                          version: crypto.randomUUID(),
                          date: Date.now(),
                          comment: 'Восстановлено · ' + t.comment,
                        }),
                      )
                    }
                  >
                    Восстановить новой версией
                  </button>
                )}
              </details>
            ))}
        </section>
        <section className="panel box stack">
          <h2>История замеров</h2>
          {data.observations
            .slice()
            .reverse()
            .map((o) => (
              <details key={o.id}>
                <summary>
                  {new Date(o.at).toLocaleString('ru')} · {o.event} · {o.method}
                </summary>
                <small>{data.templates.find((t) => t.version === o.version)?.comment}</small>
                {Object.entries(o.results).map(([k, v]) => (
                  <p key={k}>
                    {k} — {v}
                  </p>
                ))}
              </details>
            ))}
        </section>
      </div>
    )
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const inputs = new FormData(e.currentTarget)
        try {
          const names = new Set<string>()
          const fields = draft.fields.map((f) => {
            if (!f.name.trim() || names.has(f.name)) throw Error()
            if (
              f.kind === 'Вычисление' &&
              (!names.has(f.options[0]) ||
                !names.has(f.options[2]) ||
                !['+', '-'].includes(f.options[1]))
            )
              throw Error()
            names.add(f.name)
            if (f.kind.includes('вариант') && f.options.length < 2) throw Error()
            if (f.kind !== 'Тест') return f
            const questions = f.questions
            score(
              questions,
              questions.map(() => 0),
            )
            return { ...f, questions }
          })
          const t = template.parse({
            ...draft,
            fields,
            version: crypto.randomUUID(),
            parent: draft.id === current.id ? current.version : undefined,
            date: Date.now(),
            comment: inputs.get('comment') || 'Изменение шаблона',
          })
          await update((d) => d.templates.push(t))
          choose(t.id)
          set(undefined)
          warn('')
        } catch {
          warn('Проверьте уникальные имена полей, варианты ответов и баллы. Нужна хотя бы одна метрика.')
        }
      }}
    >
      <label>
        Шаблон
        <input required value={draft.name} onChange={(e) => set({ ...draft, name: e.target.value })} />
      </label>
      {draft.fields.map((f, i) => (
        <div className="panel box stack" key={i}>
          <input
            required
            placeholder="Название метрики"
            value={f.name}
            onChange={(e) => change(i, { name: e.target.value })}
          />
          <select
            value={f.kind}
            onChange={(e) =>
              change(i, {
                kind: e.target.value as Field['kind'],
                questions:
                  e.target.value === 'Тест' && !f.questions.length ? [newQuestion()] : f.questions,
              })
            }
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {f.kind === 'Тест' ? (
            <QuestionEditor questions={f.questions} change={(questions) => change(i, { questions })} />
          ) : f.kind.includes('вариант') || f.kind === 'Вычисление' ? (
            <label>
              {f.kind === 'Вычисление'
                ? 'Два предыдущих поля, например А,+,Б или А,-,Б'
                : 'Варианты через запятую'}
              <input
                required
                value={f.options.join(',')}
                onChange={(e) => change(i, { options: e.target.value.split(',').map((s) => s.trim()) })}
              />
            </label>
          ) : (
            <input
              placeholder="Единица измерения"
              value={f.unit}
              onChange={(e) => change(i, { unit: e.target.value })}
            />
          )}
          <button
            className="link"
            type="button"
            onClick={() => {
              set({ ...draft, fields: draft.fields.filter((_, j) => i !== j) })
            }}
          >
            Убрать поле
          </button>
        </div>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() => set({ ...draft, fields: [...draft.fields, { ...makeField('Поле'), name: '' }] })}
      >
        + Добавить метрику
      </button>
      <input placeholder="Комментарий к версии" name="comment" />
      {error && <p role="alert">{error}</p>}
      <button className="primary">Опубликовать версию</button>
      <button
        type="button"
        onClick={() => {
          set(undefined)
        }}
      >
        Отмена
      </button>
    </form>
  )
}
