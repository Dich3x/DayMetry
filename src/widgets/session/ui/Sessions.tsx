import { AppearancePicker } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'
import { useEditing } from '@/shared/lib/editing'
import {
  removeSession,
  duration,
  memberships,
  activityFor,
  update,
  type Activity,
  type Entry,
  type Journal,
  dueDayEnd,
  elapsed,
  belowMinimum,
  reachedMaximum,
  matchesTimer,
  timerClock,
  switchTimer,
  advanceSurvey,
  unfinished,
  finish,
  pauseTimer,
  ask,
  hhmm,
  minutesOfDay,
  spans,
} from '@/entities/journal'
import { TaskLinks, applyLinks } from '@/features/link-tasks'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Survey, commitSurvey } from '@/features/check-in'
import { Modal } from '@/shared/ui/Modal'

export function useTimer(data: Journal) {
  const [now, tick] = useState(Date.now())
  const [switching, select] = useState(false)
  const [warningId, setWarningId] = useState<string>()
  const t = data.timer
  const seconds = t ? Math.floor(elapsed(t, now) / 1000) : 0
  const over = t && reachedMaximum(t, now)
  const navigate = useNavigate()
  useEffect(() => {
    if (!t) return
    const id = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(id)
  }, [t])
  useEffect(() => {
    if (!over || t?.notified || dueDayEnd(data, Date.now()) !== undefined) return
    let send = false
    void update((d) => {
      if (d.timer && d.timer.id === t?.id && !d.timer.notified && reachedMaximum(d.timer, Date.now())) {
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
  }, [over, t?.notified, t?.id])
  useEffect(() => {
    if (!t) select(false)
  }, [t])
  function start(target: Activity | string) {
    if (data.pending) return
    const item =
      unfinished(data).find((s) => matchesTimer(s, target))?.activity ??
      (typeof target === 'string' ? undefined : target)
    if (item?.minutes && 'Notification' in window && Notification.permission === 'default')
      void Notification.requestPermission()
    void update((d) => {
      if (d.timer?.id !== t?.id || dueDayEnd(d, Date.now()) !== undefined) return
      switchTimer(d, target, Date.now())
    })
    tick(Date.now())
    select(false)
    navigate('/')
  }
  const pause = () =>
    update((d) => {
      if (d.timer && d.timer.id === t?.id) pauseTimer(d.timer, Date.now())
    })
  const warning = warningId ? unfinished(data).find((s) => s.id === warningId) : undefined
  function complete(id: string) {
    setWarningId(undefined)
    void update((d) => finish(d, Date.now(), id))
  }
  function end(id: string) {
    const session = unfinished(data).find((s) => s.id === id)
    if (!session) return
    if (belowMinimum(session, Date.now())) setWarningId(id)
    else complete(id)
  }
  const stop = () => t && end(t.id)
  return {
    seconds,
    start,
    active: t?.activity,
    paused: t?.intervals.at(-1)?.[1] !== null,
    pause,
    stop,
    end,
    switching,
    select,
    warning,
    cancelWarning: () => setWarningId(undefined),
    confirmWarning: () => warning && complete(warning.id),
  }
}

export function EarlyFinish({ timer }: { timer: ReturnType<typeof useTimer> }) {
  const { warning, cancelWarning, confirmWarning } = timer
  if (!warning) return null
  const now = Date.now()
  const early = belowMinimum(warning, now)
  return (
    <Modal title={early ? 'Минимум не достигнут' : 'Минимум достигнут'} close={cancelWarning}>
      <div className="stack">
        <p className="[overflow-wrap:anywhere]">
          «{warning.activity.title}» · минимум {warning.activity.minMinutes} мин
        </p>
        <p>Время без пауз — {timerClock(Math.floor(elapsed(warning, now) / 1000))}</p>
        <div className="flex flex-wrap gap-3">
          <button className="secondary" onClick={cancelWarning}>
            Отмена
          </button>
          <button className="primary" onClick={confirmWarning}>
            {early ? 'Всё равно завершить' : 'Завершить'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function FinishForm({ data }: { data: Journal }) {
  const editing = useEditing()
  const p = data.pending!
  const form = data.templates.find((t) => t.version === p.version)!
  const entry = data.entries.find((e) => e.id === p.id)!
  const [links, setLinks] = useState(
    entry.links ?? (entry.activity.taskId ? { [entry.activity.taskId]: 'В работе' } : {}),
  )
  return (
    <div className="stack">
      {editing && <TaskLinks data={data} initial={links} change={setLinks} />}
      <p>{entry.activity.title} · Время сохранено</p>
      {data.timer && data.timer.intervals.at(-1)?.[1] === null && (
        <small>Таймер «{data.timer.activity.title}» продолжает идти.</small>
      )}
      {!!p.queue?.length && <small>Опросов после этого — {p.queue.length}</small>}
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
            if (editing) applyLinks(d, p.id, links)
            commitSurvey(d, { ...o, session: p.id })
            advanceSurvey(d, Date.now())
          })
        }
      />
    </div>
  )
}

export function SessionDetails({ data, entry }: { data: Journal; entry: Entry }) {
  return (
    <div className="stack">
      <h3 className="font-semibold">
        {entry.activity.title} · {duration(entry.duration)}
      </h3>
      <p>
        {memberships(entry.activity)
          .map((g) => g.name)
          .join(' · ')}
      </p>
      {spans(entry).map(([from, to], i) => (
        <p key={i}>
          {new Date(from).toLocaleString('ru')} – {new Date(to).toLocaleTimeString('ru')}
        </p>
      ))}
      {data.tasks
        .filter((t) => entry.links?.[t.id])
        .map((t) => (
          <p key={t.id}>
            {t.title} · {entry.links?.[t.id]}
          </p>
        ))}
      {entry.note && <p className="whitespace-pre-wrap">{entry.note}</p>}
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
  const choices = [...data.catalog, ...data.tasks.map((t) => activityFor(data, t))]
  if (
    entry &&
    !choices.some((a) => a.title === entry.activity.title && a.taskId === entry.activity.taskId)
  )
    choices.push(entry.activity)
  const [selected, choose] = useState(
    entry
      ? choices.findIndex((a) => a.title === entry.activity.title && a.taskId === entry.activity.taskId)
      : 0,
  )
  const [personalize, customize] = useState(false)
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
        const choice = choices[selected]
        if (!choice) return warn('Выберите занятие или задачу.')
        const row = {
          ...entry,
          date,
          id: entry?.id ?? crypto.randomUUID(),
          activity: {
            ...(entry &&
            choice.title === entry.activity.title &&
            entry.activity.taskId === choice.taskId
              ? entry.activity
              : choice),
            ...readAppearance(fd),
          },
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
          ) ||
          unfinished(data).some((t) =>
            t.intervals.some(([a, b]) => proposed.some(([x, y]) => x < (b ?? Date.now()) && y > a)),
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
          value={selected}
          onChange={(e) => choose(Number(e.target.value))}
          required
        >
          {choices.map((a, i) => (
            <option key={i} value={i}>
              {a.taskId ? 'Задача · ' : ''}
              {a.title}
            </option>
          ))}
        </select>
      </label>
      <label className="choice">
        <input type="checkbox" checked={personalize} onChange={(e) => customize(e.target.checked)} />
        Свой значок и цвет записи
      </label>
      {personalize && <AppearancePicker value={entry?.activity} />}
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
      {entry && choices[selected]?.template && (
        <label className="choice">
          <input name="again" type="checkbox" />
          Пройти опрос после сохранения
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="primary">Сохранить</button>
      {entry && (
        <button
          className="danger"
          type="button"
          onClick={async () => {
            const linked = data.observations.filter((o) => o.session === entry.id).length
            if (
              !confirm(
                'Удалить «' +
                  entry.activity.title +
                  '» из истории? Связанные опросы (' +
                  linked +
                  ') также будут удалены. Задачи и само занятие останутся.',
              )
            )
              return
            await update((d) => removeSession(d, entry.id))
            close()
          }}
        >
          Удалить из истории
        </button>
      )}
    </form>
  )
}
