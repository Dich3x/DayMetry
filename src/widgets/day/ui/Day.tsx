import { useState } from 'react'
import { BellRing, Sunrise, Moon, X } from 'lucide-react'
import {
  local,
  sleepMinutes,
  duration,
  closeDayTimers,
  hasUnfinishedActivities,
  today,
  update,
  type Journal,
  type DayReminder,
  type Observation,
  type Template,
  latest,
} from '@/entities/journal'
import { Survey, commitSurvey } from '@/features/check-in'

export function DayForm({
  data,
  close,
  calendarDate,
}: {
  data: Journal
  close: (date?: string) => void
  calendarDate?: string
}) {
  const last = data.days.at(-1)
  const initial = data.days.find((d) => d.date === calendarDate)
  const [ending] = useState(() => (!calendarDate && last && !last.end ? last : undefined))
  const [bed, setBed] = useState(initial?.bed ?? (calendarDate ? '' : (last?.end ?? '')))
  const [asleep, setAsleep] = useState(initial?.asleep ?? '')
  const [woke, setWoke] = useState(initial?.woke ?? (calendarDate ? calendarDate + 'T07:00' : local()))
  const [manual, setManual] = useState(() => {
    if (
      initial?.sleep === undefined ||
      (initial.asleep && sleepMinutes(initial.asleep, initial.woke) === initial.sleep)
    )
      return ''
    return String(Math.round((initial.sleep * 100) / 60) / 100)
  })
  const [end, setEnd] = useState(calendarDate ? (initial?.end ?? '') : local())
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
  const otherDays = data.days.filter((d) => d !== initial)
  const needsEnd = otherDays.some((d) => d.date > date)
  const closing = !!ending || (!!calendarDate && !!end && (initial ? !initial.end : date === today()))
  const timerBlocksEnd = closing && hasUnfinishedActivities(data)
  const error = ending
    ? timerBlocksEnd || end < ending.woke
    : !woke ||
      bed > woke ||
      (!!asleep && (asleep < bed || asleep > woke)) ||
      (!!calendarDate && !!end && end < woke) ||
      !!timerBlocksEnd ||
      (needsEnd && (!calendarDate || !end)) ||
      otherDays.some((d) => d.date === date || (!d.end && d.date < date))
  async function save(o?: Observation) {
    await update((d) => {
      if (closing) {
        if (hasUnfinishedActivities(d)) return
        const open = ending ?? initial
        if (open && !d.days.some((item) => item.date === open.date && !item.end)) return
        const now = new Date()
        closeDayTimers(d, end < local(now) ? Date.parse(end) : now.getTime())
      }
      if (ending) {
        const day = d.days.find((item) => item.date === ending.date)
        if (!day) return
        if (!day.end) day.end = end
      } else {
        if (initial) d.days = d.days.filter((day) => day.date !== initial.date)
        if (d.days.some((day) => day.date === date)) throw Error('День уже существует.')
        d.days.push({
          date,
          woke,
          bed,
          asleep,
          sleep: minutes,
          end: calendarDate ? end : '',
          autoEnded: initial?.end === end ? initial.autoEnded : undefined,
          zone: initial?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
        })
        d.days.sort((a, b) => a.date.localeCompare(b.date))
      }
      if (o) commitSurvey(d, o)
    })
    close(date)
  }
  if (next) return <Survey form={next} event={ending ? 'Вечер' : 'Утро'} done={save} />
  if (ending && last?.end) return <p role="status">День уже завершён · Отбой в {last.end.slice(-5)}</p>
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
            {calendarDate ? 'Отбой перед сном' : 'Отбой'}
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
          {calendarDate && (
            <label>
              Завершение дня
              <input
                required={needsEnd}
                type="datetime-local"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
              <small>
                {needsEnd
                  ? 'Укажите время завершения прошедшего дня.'
                  : 'Оставьте пустым, если день ещё идёт.'}
              </small>
            </label>
          )}
        </>
      )}
      {!calendarDate && forms.length > 0 && (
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
      {closing && !timerBlocksEnd && (data.timer || data.pausedTimers.length > 0) && (
        <small>
          Время работы сохранится. Таймеры задач встанут на паузу. Продолжить работу можно в «Задачах».
        </small>
      )}
      {error && (
        <p role="alert">
          {timerBlocksEnd
            ? 'Перед завершением дня завершите все начатые занятия, включая те, что на паузе.'
            : 'Проверьте порядок дат. За одну дату можно начать один день. Незавершённым может быть только последний день.'}
        </p>
      )}
      <button className="primary" disabled={!!error}>
        {form ? 'К опросу' : 'Сохранить'}
      </button>
      {initial && (
        <button
          className="danger"
          type="button"
          onClick={async () => {
            if (
              !confirm(
                'Удалить запись дня за ' +
                  initial.date +
                  ' вместе с данными сна? Замеры, занятия и планы сохранятся.',
              )
            )
              return
            await update((d) => {
              d.days = d.days.filter((day) => day.date !== initial.date)
            })
            close()
          }}
        >
          Удалить запись дня
        </button>
      )}
    </form>
  )
}
export function DayStrip({
  data,
  open,
  reminder,
  showDay,
}: {
  data: Journal
  open: (title: string) => void
  reminder?: DayReminder
  showDay: boolean
}) {
  const [dismissed, dismiss] = useState(() => localStorage.getItem('daymetry-dismissed'))
  const id = reminder && reminder.kind + reminder.at
  const visible = reminder && dismissed !== id
  if (!showDay && !visible) return null
  const last = data.days.at(-1)
  const ending = last && !last.end
  if (last?.end && last.date === local().slice(0, 10))
    return (
      <div className="panel box mb-4" role="status">
        {last.autoEnded ? 'День завершён автоматически' : 'День завершён'} · Отбой в {last.end.slice(-5)}
      </div>
    )
  const action = ending ? 'Завершить день' : 'Начать день'
  const busy = !!ending && hasUnfinishedActivities(data)
  return (
    <section
      className={`panel flex flex-wrap items-center justify-between gap-3 px-4 py-3 mb-4 ${
        visible ? 'sticky top-2 z-3' : ''
      }`}
    >
      {visible ? (
        <b className="flex items-center gap-2 text-accent" role="status">
          <BellRing size={18} /> {reminder.title} · {reminder.at.slice(-5)}
        </b>
      ) : (
        <span className="flex items-center gap-2">
          {ending ? <Moon size={18} /> : <Sunrise size={18} />}
          {ending
            ? 'Подъём в ' +
              last.woke.slice(-5) +
              (last.sleep !== undefined ? ' · Сон ' + duration(last.sleep) : '')
            : 'Как спалось?'}
        </span>
      )}
      <div className="flex items-center gap-3">
        <button className="link day-action" onClick={() => open(action)} disabled={busy}>
          {busy
            ? data.pausedTimers.some((t) => !t.activity.taskId)
              ? 'Сначала завершите начатые занятия'
              : 'Сначала остановите таймер'
            : action}
        </button>
        {visible && id && (
          <button
            className="round"
            aria-label="Скрыть напоминание"
            onClick={() => {
              localStorage.setItem('daymetry-dismissed', id)
              dismiss(id)
            }}
          >
            <X />
          </button>
        )}
      </div>
    </section>
  )
}
