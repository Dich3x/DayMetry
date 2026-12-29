import { useEffect, useState } from 'react'
import { z } from 'zod'
import {
  inputs,
  numericScore,
  planRow,
  planScore,
  readinessRecord,
  readinessScore,
  readinessTasks,
  type Exercise,
} from '@/entities/journal'

type Props = { name: string; initial?: string; minutes?: number }
function restore(raw?: string): unknown {
  try {
    return raw && JSON.parse(raw)
  } catch {
    return undefined
  }
}
function Result({ name, value, answers }: { name: string; value?: number; answers?: unknown }) {
  return (
    <>
      <input type="hidden" name={name} value={value ?? ''} />
      {answers && <input type="hidden" name={name + '-raw'} value={JSON.stringify(answers)} />}
      {value !== undefined && <strong className="text-accent">Результат · {value} из 10</strong>}
    </>
  )
}

export function ExerciseFields({ kind, ...props }: Props & { kind: Exercise }) {
  if (kind === 'readiness') return <Readiness {...props} />
  if (kind === 'plan') return <Plan {...props} />
  return <Numeric kind={kind} {...props} />
}

function Numeric({ name, kind, initial, minutes }: Props & { kind: keyof typeof inputs }) {
  const labels = inputs[kind]
  const [values, set] = useState(
    () =>
      z.array(z.string()).length(labels.length).safeParse(restore(initial)).data ??
      labels.map((_, i) => (kind === 'distractions' && i === 0 && minutes ? String(minutes) : '')),
  )
  return (
    <>
      <small>
        {kind === 'distractions'
          ? 'Исключите плановые перерывы. Частота за час и доля потерянного времени дают до 5 баллов каждая.'
          : kind === 'pace'
            ? 'Сравните темп в одинаковых единицах. Отклонение до 5% даёт 10 баллов, свыше 30% — 0.'
            : 'Для плана и факта используйте одни единицы, например минуты йоги или повторения. За весь объём — 10 баллов.'}
      </small>
      {labels.map((label, i) => (
        <label className="flex items-center justify-between gap-2" key={label}>
          {label}
          <input
            type="number"
            step={kind === 'distractions' && i === 1 ? 1 : 'any'}
            min={i === 0 ? 0.000001 : 0}
            max={i === 2 && values[0] ? Number(values[0]) : undefined}
            data-blank={values[i] ? undefined : label}
            value={values[i]}
            onChange={(e) => set(values.map((v, j) => (i === j ? e.target.value : v)))}
          />
        </label>
      ))}
      <Result
        name={name}
        value={numericScore(kind, values)}
        answers={values.some(Boolean) ? values : undefined}
      />
    </>
  )
}

const empty = { name: '', weight: 2, percent: '' }
function Plan({ name, initial }: Props) {
  const [rows, set] = useState(
    () => planRow.array().min(1).safeParse(restore(initial)).data ?? [empty],
  )
  function change(i: number, patch: Partial<typeof empty>) {
    set(rows.map((row, j) => (i === j ? { ...row, ...patch } : row)))
  }
  return (
    <>
      <small>
        Добавьте задачи из плана, включая те, к которым не приступали (0%). Вес задачи зависит от
        приоритета.
      </small>
      {rows.map((row, i) => (
        <div className="grid gap-2" key={i}>
          <label>
            Задача {i + 1}
            <input
              placeholder="Название по желанию"
              value={row.name}
              onChange={(e) => change(i, { name: e.target.value })}
            />
          </label>
          <div className="flex gap-2 items-end">
            <label className="grow min-w-0">
              Приоритет
              <select
                value={row.weight}
                onChange={(e) => change(i, { weight: Number(e.target.value) })}
              >
                <option value="1">Низкий · 1</option>
                <option value="2">Средний · 2</option>
                <option value="3">Высокий · 3</option>
              </select>
            </label>
            <label className="w-28">
              Готово, %
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={row.percent}
                data-blank={row.percent ? undefined : 'Готово, % · задача ' + (i + 1)}
                onChange={(e) => change(i, { percent: e.target.value })}
              />
            </label>
          </div>
          {rows.length > 1 && (
            <button
              type="button"
              className="link"
              onClick={() => set(rows.filter((_, j) => i !== j))}
            >
              Убрать задачу {i + 1}
            </button>
          )}
        </div>
      ))}
      <button type="button" className="secondary" onClick={() => set([...rows, empty])}>
        + Задача плана
      </button>
      <Result
        name={name}
        answers={rows.some((r) => r.percent || r.name || r.weight !== 2) ? rows : undefined}
        value={planScore(rows)}
      />
    </>
  )
}

function Readiness({ name, initial }: Props) {
  const [saved] = useState(() => readinessRecord.safeParse(restore(initial)).data)
  const [tasks, setTasks] = useState(() => saved ?? readinessTasks())
  const [answers, setAnswers] = useState<string[]>(() => saved?.responses ?? Array(10).fill(''))
  // Four memory trials, then two timed blocks. Start each block explicitly.
  const [stage, setStage] = useState(saved ? 6 : 0)
  const [active, start] = useState(false)
  const [deadline, setDeadline] = useState(0)
  const [seconds, tick] = useState(0)
  const memory = stage < 4
  const timed = stage === 4 || stage === 5
  const offset = memory ? stage : stage === 4 ? 4 : 7
  const record = { ...tasks, responses: answers }
  function advance() {
    setDeadline(0)
    start(false)
    setStage(stage + 1)
  }
  useEffect(() => {
    if (!deadline) return
    const id = setInterval(() => {
      const left = Math.ceil((deadline - Date.now()) / 1000)
      tick(Math.max(0, left))
      if (left <= 0) {
        setDeadline(0)
        start(false)
        setStage(stage + 1)
      }
    }, 150)
    return () => clearInterval(id)
  }, [deadline, stage])
  if (stage === 6)
    return (
      <>
        <Result name={name} value={readinessScore(record)} answers={record} />
        <details>
          <summary>Проверить ответы</summary>
          <small>
            Задание · ваш ответ / верный ответ. В последних трёх строках искали цифру {tasks.target}
            .
          </small>
          {answers.map((answer, i) => (
            <p key={i}>
              {i + 1}. {tasks.memory[i] ?? tasks.sums[i - 4] ?? tasks.rows[i - 7]} · {answer || '—'}{' '}
              / {tasks.expected[i]}
            </p>
          ))}
        </details>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            setTasks(readinessTasks())
            setAnswers(Array(10).fill(''))
            setStage(0)
          }}
        >
          Пройти заново
        </button>
      </>
    )
  const prompts = memory ? ['Цифры в обратном порядке'] : stage === 4 ? tasks.sums : tasks.rows
  const title = memory
    ? 'Память · ' + (stage + 1) + ' из 4'
    : stage === 4
      ? 'Устный счёт'
      : 'Внимание'
  return (
    <>
      <b>{title}</b>
      <small>
        {memory
          ? 'Запомните последовательность и скройте её. Затем введите цифры в обратном порядке.'
          : stage === 4
            ? 'Решите три примера за 30 секунд.'
            : 'За 20 секунд посчитайте, сколько раз цифра ' +
              tasks.target +
              ' встречается в каждой строке.'}
      </small>
      {memory && !active && (
        <strong className="text-center text-xl tracking-widest">{tasks.memory[stage]}</strong>
      )}
      {!active ? (
        <button
          data-blank={title}
          type="button"
          className="secondary"
          onClick={() => {
            start(true)
            if (timed) {
              const limit = stage === 4 ? 30 : 20
              tick(limit)
              setDeadline(Date.now() + limit * 1000)
            }
          }}
        >
          {memory ? 'Скрыть цифры' : 'Начать · ' + (stage === 4 ? 30 : 20) + ' с'}
        </button>
      ) : (
        <div
          className="stack"
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
        >
          {timed && <b>Осталось {seconds} с</b>}
          {prompts.map((prompt, i) => (
            <label key={i}>
              <span className="font-mono">{prompt}</span>
              <input
                inputMode="numeric"
                autoFocus={!i}
                data-blank={i === 0 ? title : undefined}
                maxLength={memory ? stage + 3 : 4}
                value={answers[offset + i]}
                onChange={(e) => {
                  if (deadline && Date.now() >= deadline) return
                  const next = [...answers]
                  next[offset + i] = e.target.value.replace(/\D/g, '')
                  setAnswers(next)
                }}
              />
            </label>
          ))}
          <button type="button" className="secondary" onClick={advance}>
            {stage === 5 ? 'Проверить ответы' : 'Дальше'}
          </button>
          <small>Каждый верный ответ даёт 1 балл. Пропущенное задание даёт 0 баллов.</small>
        </div>
      )}
    </>
  )
}
