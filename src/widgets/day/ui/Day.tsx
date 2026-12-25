import { useState } from 'react'
import { Sunrise, Moon } from 'lucide-react'
import {
  local,
  sleepMinutes,
  duration,
  update,
  type Journal,
  type Observation,
  type Template,
  latest,
} from '@/entities/journal'
import { Survey, commitSurvey } from '@/features/check-in'

export function DayForm({ data, close }: { data: Journal; close: () => void }) {
  const last = data.days.at(-1)
  const ending = last && !last.end
  const [bed, setBed] = useState(last?.end ?? '')
  const [asleep, setAsleep] = useState('')
  const [woke, setWoke] = useState(local())
  const [manual, setManual] = useState('')
  const [end, setEnd] = useState(local())
  const forms = latest(data.templates)
  const [selected, select] = useState('')
  const form = forms.find((t) => t.id === selected)
  const [next, setNext] = useState<Template>()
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
  async function save(o?: Observation) {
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
      if (o) commitSurvey(d, o)
    })
    close()
  }
  if (next) return <Survey form={next} event={ending ? 'Вечер' : 'Утро'} done={save} />
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (error) return
        if (form) setNext(form)
        else void save()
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
      {forms.length > 0 && (
        <label>
          Опрос
          <select value={selected} onChange={(e) => select(e.target.value)}>
            <option value="">Без опроса</option>
            {forms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && <p role="alert">Проверьте порядок дат. За одну дату можно начать один день.</p>}
      <button className="primary" disabled={!!error}>
        {form ? 'К опросу' : 'Сохранить'}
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
