import { Hint } from '@/shared/ui/Hint'
import { Mark } from '@/shared/ui/AppearancePicker'
import { Modal } from '@/shared/ui/Modal'
import { useEffect, useRef, useState } from 'react'
import { score, local, type Template, type Observation, type Field } from '@/entities/journal'
import { ExerciseFields } from './Exercises'
import './survey.css'

function choicesFor(raw?: string): (number | null)[] {
  if (!raw) return []
  try {
    const choices = JSON.parse(raw)
    if (Array.isArray(choices)) return choices.map((x) => (Number.isInteger(x) ? x : null))
  } catch {
    // Older backups may contain an answer in a different format.
  }
  return []
}

type Missing = { label: string; target: HTMLElement }
type Mode = Exclude<Observation['method'], 'Пропуск'>
const modes = { Быстро: 'Быстро', Короткий: 'Короткий', Тест: 'Полный опрос' } as const
function visibleQuestion(f: Field, j: number, mode: Mode) {
  const last = f.questions.length - 1
  return mode !== 'Короткий' || j === 0 || j === Math.floor(last / 2) || j === last
}

function Questions({
  field,
  name,
  mode,
  initial,
}: {
  field: Field
  name: string
  mode: Mode
  initial?: string
}) {
  const [choices, setChoices] = useState(() =>
    choicesFor(initial).map((value, j) =>
      value !== null && field.questions[j]?.options[value] ? value : null,
    ),
  )
  const shown = field.questions
    .map((q, j) => ({ q, j }))
    .filter(({ j }) => visibleQuestion(field, j, mode))
  const selected = shown.filter(({ j }) => choices[j] != null)
  const result =
    selected.length >= 0.6 * shown.length &&
    selected.some(({ q }) => q.options.some((a) => a.score !== q.options[0].score))
      ? score(
          selected.map(({ q }) => q),
          selected.map(({ j }) => choices[j]!),
        )
      : undefined
  const stored = field.questions.map((_, j) =>
    visibleQuestion(field, j, mode) ? (choices[j] ?? null) : null,
  )
  return (
    <>
      {selected.length > 0 && (
        <input type="hidden" name={name + '-raw'} value={JSON.stringify(stored)} />
      )}
      <input type="hidden" name={name} value={result ?? ''} />
      {shown.map(({ q, j }) => (
        <fieldset key={j}>
          <legend>{q.text}</legend>
          <div className="survey-options">
            {q.options.map((a, k) => (
              <label key={k}>
                <input
                  type="radio"
                  name={name + '-' + j}
                  value={k}
                  data-blank={k === 0 && choices[j] == null ? q.text : undefined}
                  checked={choices[j] === k}
                  onChange={() => {
                    const next = choices.slice()
                    next[j] = k
                    setChoices(next)
                  }}
                />
                <span>
                  {a.label}{' '}
                  <span>
                    ({a.score > 0 ? '+' : ''}
                    {a.score})
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <small aria-live="polite">
        Ответов · {selected.length} из {shown.length}
        {result !== undefined && <strong className="text-accent"> · {result} из 10</strong>}
      </small>
    </>
  )
}

function readSurvey(form: Template, element: HTMLFormElement, mode: Mode, o: Observation) {
  const data = new FormData(element)
  const missing: Missing[] = []
  const fast = mode === 'Быстро'
  form.fields.forEach((f, i) => {
    const key = String(i)
    const target = (name: string) => element.querySelector<HTMLElement>('[name="' + name + '"]')!
    if (f.kind === 'Тест' && !fast) {
      const result = data.get(key)
      const raw = data.get(key + '-raw')
      if (raw) o.answers[key] = String(raw)
      if (result) o.results[f.name] = Number(result)
      for (const control of element.querySelectorAll<HTMLElement>(
        '[data-test-field="' + key + '"] [data-blank]',
      )) {
        missing.push({ label: f.name + ' · ' + control.dataset.blank, target: control })
      }
    } else if (f.kind === 'Вычисление') {
      const [a, op, b] = f.options
      const x = Number(o.results[a]),
        y = Number(o.results[b])
      if (Number.isFinite(x + y)) o.results[f.name] = op === '+' ? x + y : x - y
    } else {
      const answer = data.getAll(key).join(', ').trim()
      if (answer === '') {
        if (mode !== 'Тест') missing.push({ label: f.name, target: target(key) })
      } else
        o.results[f.name] = ['Тест', 'Шкала', 'Число', 'Длительность'].includes(f.kind)
          ? Number(answer)
          : answer
    }
  })
  return missing
}

export function Survey({
  form,
  event,
  done,
  quick = false,
  initial,
  cancel,
  submitLabel,
  minutes,
}: {
  form: Template
  event: string
  done: (answer: Observation) => void
  quick?: boolean
  initial?: Observation
  cancel?: () => void
  submitLabel?: string
  minutes?: number
}) {
  const [mode, toggle] = useState<Mode>(
    initial && initial.method !== 'Пропуск' ? initial.method : quick ? 'Быстро' : 'Тест',
  )
  const fast = mode === 'Быстро'
  const originalTime = initial && local(new Date(initial.at))
  const [time, setTime] = useState(originalTime)
  const [error, warn] = useState('')
  const [review, setReview] = useState<{ missing: Missing[]; answer: Observation }>()
  const ref = useRef<HTMLFormElement>(null)
  useEffect(() => {
    ref.current?.closest('dialog')?.scrollTo(0, 0)
  }, [])
  function submit(element?: HTMLFormElement) {
    const o: Observation = {
      id: initial?.id ?? crypto.randomUUID(),
      session: initial?.session,
      event,
      at: initial ? (time && time !== originalTime ? Date.parse(time) : initial.at) : Date.now(),
      version: form.version,
      method: element ? mode : 'Пропуск',
      answers: {},
      results: {},
    }
    if (element) {
      const missing = readSurvey(form, element, mode, o)
      if (!Object.keys(o.results).length && !Object.keys(o.answers).length) o.method = 'Пропуск'
      if (missing.length) return setReview({ missing, answer: o })
      if (o.method === 'Пропуск')
        return warn(
          cancel
            ? 'Укажите хотя бы одну оценку.'
            : 'Укажите хотя бы одну оценку или пропустите опрос.',
        )
    }
    done(o)
  }
  function resume(item?: Missing) {
    setReview(undefined)
    if (item)
      requestAnimationFrame(() => {
        item.target.focus({ preventScroll: true })
        item.target.scrollIntoView({ block: 'center' })
      })
  }
  return (
    <>
      <form
        className="stack survey"
        ref={ref}
        onSubmit={(e) => {
          e.preventDefault()
          submit(e.currentTarget)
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
        <div className="survey-modes" role="group" aria-label="Режим опроса">
          {(Object.keys(modes) as Mode[]).map((m) => (
            <button
              type="button"
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                warn('')
                toggle(m)
              }}
            >
              {modes[m]}
            </button>
          ))}
        </div>
        <Hint
          short={
            fast
              ? 'Оценки от 0 до 10.'
              : mode === 'Короткий'
                ? 'До трёх вопросов на тест.'
                : 'Баллы рассчитываются по ответам.'
          }
          detailed={
            fast
              ? 'Поставьте оценки от 0 до 10. Пустое поле останется без оценки.'
              : mode === 'Короткий'
                ? 'До трёх вопросов на тест. Расчёты и задания сохраняются полностью.'
                : 'Все вопросы. Баллы за ответы пересчитываются в оценку от 0 до 10.'
          }
        />
        {form.fields.map((f, i) => {
          const name = String(i)
          const value = initial?.results[f.name]
          const title = (
            <span className="inline-flex items-center gap-2">
              <Mark item={f} size={16} />
              {f.name}
            </span>
          )
          if (f.kind === 'Вычисление') return null
          if (f.kind === 'Тест') {
            return (
              <div key={i}>
                <fieldset hidden={!fast} disabled={!fast}>
                  <label className="flex justify-between items-center gap-2">
                    {title}
                    <input
                      type="number"
                      step="any"
                      min={0}
                      max={10}
                      placeholder="0–10"
                      name={fast ? name : undefined}
                      defaultValue={value ?? ''}
                    />
                  </label>
                </fieldset>
                <fieldset
                  hidden={fast}
                  disabled={fast}
                  className="survey-test"
                  data-test-field={name}
                >
                  <legend>{title}</legend>
                  {f.exercise ? (
                    <ExerciseFields
                      kind={f.exercise}
                      name={name}
                      minutes={minutes}
                      initial={initial?.answers[name]}
                    />
                  ) : (
                    <Questions name={name} field={f} mode={mode} initial={initial?.answers[name]} />
                  )}
                </fieldset>
              </div>
            )
          }
          if (f.kind === 'Несколько вариантов')
            return (
              <fieldset key={i}>
                <legend>{title}</legend>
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
                {title}
                <select name={name} defaultValue={value ?? ''}>
                  <option value="">Не выбрано</option>
                  {(f.kind === 'Да / нет' ? ['Да', 'Нет'] : f.options).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )
          const scale = f.kind === 'Шкала'
          return (
            <label key={i} className={scale ? 'flex justify-between items-center' : ''}>
              {title} {f.unit}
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
      {review && (
        <Modal title="Не все поля заполнены" close={() => resume()}>
          <div className="stack">
            <p>Осталось заполнить · {review.missing.length}</p>
            <div className="survey-missing">
              {review.missing.map((item, i) => (
                <button type="button" key={i} onClick={() => resume(item)}>
                  {item.label}
                </button>
              ))}
            </div>
            {review.answer.method === 'Пропуск' ? (
              <p role="alert">
                Укажите хотя бы одну оценку или завершите опрос как пропущенный.
                {initial && ' Прежние ответы будут удалены.'}
              </p>
            ) : (
              <p>
                Введённые ответы сохранятся. Пропуски не считаются нулями.
                {!fast &&
                  ' Для оценки теста нужно ответить минимум на 60% показанных вопросов. Для расчёта нужны все числа.'}
              </p>
            )}
            <button type="button" className="primary" onClick={() => resume(review.missing[0])}>
              Заполнить пропуски
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setReview(undefined)
                done(review.answer)
              }}
            >
              Завершить с пропусками
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
