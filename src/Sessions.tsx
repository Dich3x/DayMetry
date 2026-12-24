import { TaskLinks, applyLinks } from './Tasks'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { update, type Activity, type Entry, type Journal } from './db'
import { elapsed, begin, finish, pauseTimer, ask } from './timer'
import { hhmm, minutesOfDay } from './demo'
import { spans } from './plans'

import { Survey, commitSurvey } from './Surveys'

export function useTimer(data: Journal) {
  const [now, tick] = useState(Date.now())
  const [switching, select] = useState(false)
  const t = data.timer
  const seconds = t ? Math.floor(elapsed(t, now) / 1000) : 0
  const over = t && seconds >= t.activity.minutes * 60
  const navigate = useNavigate()
  useEffect(() => {
    if (!t) return
    const id = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(id)
  }, [t])
  useEffect(() => {
    if (!over || t?.notified) return
    let send = false
    void update((d) => {
      if (
        d.timer &&
        !d.timer.notified &&
        elapsed(d.timer, Date.now()) >= d.timer.activity.minutes * 60000
      ) {
        d.timer.notified = true
        send = true
      }
    }).then(async () => {
      if (
        send &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        'serviceWorker' in navigator
      ) {
        const registration = await navigator.serviceWorker.getRegistration()
        await registration?.showNotification('Время вышло', {
          body: 'Пора остановиться. Таймер продолжает идти.',
        })
      }
    })
  }, [over, t?.notified])
  function start(a: Activity) {
    if (data.pending) return
    if ('Notification' in window && Notification.permission === 'default')
      void Notification.requestPermission()
    void update((d) => {
      if (t && d.timer) finish(d, Date.now(), a)
      else if (!t) begin(d, a, Date.now())
    })
    tick(Date.now())
    select(false)
    navigate('/')
  }
  const pause = () =>
    update((d) => {
      if (d.timer) pauseTimer(d.timer, Date.now())
    })
  const stop = () => update((d) => finish(d, Date.now()))
  return {
    seconds,
    start,
    active: t?.activity,
    paused: t?.intervals.at(-1)?.[1] !== null,
    pause,
    stop,
    switching,
    select,
    over,
  }
}

export function FinishForm({ data }: { data: Journal }) {
  const p = data.pending!
  const form = data.templates.find((t) => t.version === p.version)!
  const entry = data.entries.find((e) => e.id === p.id)!
  const [links, setLinks] = useState(
    entry.links ?? (entry.activity.taskId ? { [entry.activity.taskId]: 'В работе' } : {}),
  )
  return (
    <div className="stack">
      <TaskLinks data={data} initial={links} change={setLinks} />
      <p>{entry.activity.title} · Время сохранено</p>
      {p.next && (
        <div>
          После опроса — {p.next.title}{' '}
          <button
            className="link"
            onClick={() =>
              update((d) => {
                if (d.pending) delete d.pending.next
              })
            }
          >
            Отменить запуск
          </button>
        </div>
      )}
      <Survey
        form={form}
        event={entry.activity.title}
        done={(o) =>
          update((d) => {
            if (d.pending?.id !== p.id) return
            applyLinks(d, p.id, links)
            commitSurvey(d, { ...o, session: p.id })
            const next = d.pending.next
            delete d.pending
            if (next) begin(d, next, Date.now())
          })
        }
      />
    </div>
  )
}

export function SessionForm({
  data,
  entry,
  close,
  defaultDate,
}: {
  defaultDate: string
  data: Journal
  entry?: Entry
  close: () => void
}) {
  const [error, warn] = useState('')
  const [links, setLinks] = useState(entry?.links ?? {})
  const choices = data.catalog.slice()
  if (entry && !choices.some((a) => a.title === entry.activity.title)) choices.push(entry.activity)
  const [end, setEnd] = useState(false)
  const [pause, setPause] = useState(0)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const date = String(fd.get('date'))
        function time(key: string) {
          const [h, m] = String(fd.get(key)).split(':').map(Number)
          return h * 60 + m
        }
        const start = time('time')
        const duration =
          (end ? (time('end') - start + 1440) % 1440 : Number(fd.get('duration'))) -
          Number(fd.get('pause'))
        if (duration <= 0) return warn('Укажите положительную длительность без пауз.')
        const row = {
          ...entry,
          date,
          id: entry?.id ?? crypto.randomUUID(),
          activity: choices[Number(fd.get('activity'))],
          start,
          duration,
          note: String(fd.get('note')),
        }
        if (entry && (entry.start !== start || entry.duration !== duration || entry.date !== date))
          delete row.intervals
        if (pause) {
          const offset = (time('pauseAt') - start + 1440) % 1440
          if (offset <= 0 || offset >= duration) return warn('Укажите паузу внутри занятия.')
          const t0 = new Date(date + 'T00:00').setMinutes(start)
          row.intervals = [
            [t0, t0 + offset * 60000],
            [t0 + (offset + pause) * 60000, t0 + (duration + pause) * 60000],
          ]
        }
        const proposed = spans(row)
        if (
          data.entries.some(
            (e) =>
              e.id !== row.id && spans(e).some(([a, b]) => proposed.some(([x, y]) => x < b && y > a)),
          )
        )
          return warn('В это время уже есть запись. Измените начало или длительность.')
        await update((d) => {
          d.entries = [...d.entries.filter((e) => e.id !== row.id), row]
          applyLinks(d, row.id, links)
          if (!entry || fd.get('again')) ask(d, row.id, row.activity)
        })
        close()
      }}
    >
      <label>
        Деятельность
        <select
          name="activity"
          defaultValue={entry ? choices.findIndex((a) => a.title === entry.activity.title) : 0}
        >
          {choices.map((a, i) => (
            <option key={i} value={i}>
              {a.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        Дата
        <input required type="date" name="date" defaultValue={entry?.date ?? defaultDate} />
      </label>
      <label>
        Начало
        <input
          required
          type="time"
          name="time"
          defaultValue={hhmm(entry?.start ?? minutesOfDay(new Date()))}
        />
      </label>
      <button type="button" className="link" onClick={() => setEnd(!end)}>
        {end ? 'Указать длительность' : 'Указать окончание'}
      </button>
      {end ? (
        <label>
          Окончание
          <input required type="time" name="end" />
        </label>
      ) : (
        <label>
          Длительность, мин
          <input
            required
            name="duration"
            type="number"
            defaultValue={entry?.duration ?? 30}
            min="1"
            max="1440"
          />
        </label>
      )}
      <label>
        Вычесть паузы, мин
        <input
          name="pause"
          type="number"
          defaultValue={0}
          min="0"
          onChange={(e) => setPause(Number(e.target.value))}
        />
      </label>
      {pause > 0 && (
        <label>
          Начало паузы
          <input type="time" required name="pauseAt" />
        </label>
      )}
      {entry?.intervals && (
        <small>
          Интервалы ·{' '}
          {spans(entry)
            .map(
              ([a, b]) =>
                new Date(a).toLocaleTimeString('ru') + ' – ' + new Date(b).toLocaleTimeString('ru'),
            )
            .join(', ')}
          . При изменении времени интервалы заменяются.
        </small>
      )}
      <TaskLinks data={data} initial={links} change={setLinks} />
      <label>
        Заметка
        <textarea name="note" defaultValue={entry?.note} />
      </label>
      {entry && (
        <label className="choice">
          <input name="again" type="checkbox" />
          Пройти опрос после сохранения
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary">Сохранить</button>
    </form>
  )
}
