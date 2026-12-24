import { useState } from 'react'
import { Sunrise, Moon } from 'lucide-react'
import { local, sleepMinutes } from './day'
import { duration } from './demo'
import { update, type Journal } from './db'
import { latest } from './survey'
import { Survey, commitSurvey } from './Surveys'

export function DayForm({ data, close }: { data: Journal; close: () => void }) {
  const last = data.days.at(-1)
  const ending = last && !last.end
  const [bed, setBed] = useState(last?.end ?? '')
  const [asleep, setAsleep] = useState('')
  const [woke, setWoke] = useState(local())
  const [manual, setManual] = useState('')
  const [end, setEnd] = useState(local())
  const [next, setNext] = useState(false)
  const minutes = manual
    ? Math.round(Number(manual) * 60)
    : asleep
      ? sleepMinutes(asleep, woke)
      : undefined
  const date = woke.slice(0, 10)
  const error = ending
    ? end < last.woke
    : !woke ||
      bed > woke ||
      (!!asleep && (asleep < bed || asleep > woke)) ||
      data.days.some((d) => d.date === date)
  if (next)
    return (
      <Survey
        form={latest(data.templates).find((t) => t.id === (ending ? 'evening' : 'morning'))!}
        event={ending ? 'Вечер' : 'Утро'}
        done={async (o) => {
          await update((d) => {
            if (ending) d.days.find((day) => day.date === last.date)!.end = end
            else
              d.days.push({
                date,
                woke,
                bed,
                asleep,
                sleep: minutes,
                end: '',
                zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              })
            commitSurvey(d, o)
          })
          close()
        }}
      />
    )
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!error) setNext(true)
      }}
    >
      {ending ? (
        <label>
          Время отбоя
          <input required type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      ) : (
        <>
          <label>
            Отбой
            <input type="datetime-local" value={bed} onChange={(e) => setBed(e.target.value)} />
          </label>
          <label>
            Фактическое засыпание
            <input type="datetime-local" value={asleep} onChange={(e) => setAsleep(e.target.value)} />
          </label>
          <label>
            Подъём
            <input
              required
              type="datetime-local"
              value={woke}
              onChange={(e) => setWoke(e.target.value)}
            />
          </label>
          <label>
            Сон вручную, ч
            <input
              type="number"
              step=".01"
              min="0"
              max="24"
              placeholder="По времени засыпания"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
            />
          </label>
          {!error && minutes !== undefined && <p>Сон — {duration(minutes)}</p>}
        </>
      )}
      {error && <p role="alert">Проверьте порядок дат. За одну дату можно начать один день.</p>}
      <button className="primary" disabled={!!error}>
        К опросу
      </button>
    </form>
  )
}
export function DayStrip({ data, open, busy }: { data: Journal; open: () => void; busy: boolean }) {
  const last = data.days.at(-1)
  const ending = last && !last.end
  if (last?.end && last.date === local().slice(0, 10))
    return <div className="panel box mb-4">День завершён · Отбой в {last.end.slice(-5)}</div>
  const now = local().slice(-5)
  const due = ending ? data.evening : data.morning
  return (
    <section className="panel flex flex-wrap items-center justify-between gap-3 px-4 py-3 mb-4">
      <span className="flex items-center gap-2">
        {ending ? <Moon size={18} /> : <Sunrise size={18} />}
        {ending
          ? 'Подъём в ' +
            last.woke.slice(-5) +
            (last.sleep !== undefined ? ' · Сон ' + duration(last.sleep) : '')
          : 'Как спалось?'}
        {due && now >= due && <b> · По расписанию {due}</b>}
      </span>
      <button className="link" onClick={open} disabled={!!ending && busy}>
        {ending ? (busy ? 'Сначала остановите таймер' : 'Завершить день') : 'Начать день'}
      </button>
    </section>
  )
}
export function Schedule({ data }: { data: Journal }) {
  return (
    <section className="panel box stack">
      <h2>Подсказки по расписанию</h2>
      {(['morning', 'evening'] as const).map((key, i) => (
        <label key={key}>
          {i ? 'Вечер' : 'Утро'}
          <input
            type="time"
            defaultValue={data[key]}
            onChange={(e) => {
              const time = e.target.value
              void update((d) => (d[key] = time))
            }}
          />
        </label>
      ))}
    </section>
  )
}
