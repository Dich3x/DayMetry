import { AppearancePicker, Mark } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'
import { useEditing } from '@/shared/lib/editing'
import { Modal } from '@/shared/ui/Modal'
import { DayForm } from '@/widgets/day'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, CalendarDays, Clock3 } from 'lucide-react'
import {
  today,
  duration,
  groupOf,
  unfinished,
  hasOpenDay,
  sameActivity,
  hhmm,
  minutesOfDay,
  update,
  type Journal,
  type Entry,
  type Activity,
  plan,
  savePlan,
  skipOccurrence,
  goal,
  shift,
  occurs,
  progress,
  clip,
  lanes,
  type Plan,
  type Goal,
  timerTasks,
} from '@/entities/journal'
import { Timeline } from '@/widgets/dashboard'
import { Hint } from '@/shared/ui/Hint'
import './calendar.css'

export function Goals({ data, date }: { data: Journal; date: string }) {
  const all = data.customGroups
  const editing = useEditing()
  const [draft, setDraft] = useState<Goal | 'new'>()
  const initial = draft === 'new' ? undefined : draft
  if (!editing && !data.goals.length) return null
  return (
    <section className="panel box stack">
      <h2>Цели</h2>
      {data.goals.map((g) => {
        const value = progress(data, g, date)
        return (
          <div key={g.id}>
            <div className="heading">
              <b>
                <Mark item={g} />
                {all[g.target]?.name ?? g.target} · {g.period}
              </b>
              {editing && (
                <button className="link" onClick={() => setDraft(g)}>
                  Изменить цель
                </button>
              )}
            </div>
            <small>
              {g.limit} · {value} / {g.amount} {g.unit}
            </small>
            <progress value={value} max={g.amount} className="w-full accent-indigo-500" />
          </div>
        )
      })}
      {editing &&
        (Object.keys(all).length || data.catalog.length ? (
          <button className="link self-start" onClick={() => setDraft('new')}>
            + Добавить цель
          </button>
        ) : (
          <p>Чтобы добавить цель, создайте группу или занятие.</p>
        ))}
      {editing && draft && (
        <Modal title={initial ? 'Изменить цель' : 'Новая цель'} close={() => setDraft(undefined)}>
          <form
            className="stack mt-4"
            onSubmit={async (e) => {
              e.preventDefault()
              const form = e.currentTarget
              const values = Object.fromEntries(new FormData(form))
              const g = goal.parse({
                ...values,
                ...readAppearance(new FormData(form)),
                id: initial?.id ?? crypto.randomUUID(),
                amount: Number(values.amount),
              })
              await update((d) => {
                if (!initial) d.goals.push(g)
                else d.goals = d.goals.map((x) => (x.id === g.id ? g : x))
              })
              setDraft(undefined)
            }}
          >
            <select name="target" aria-label="Цель" defaultValue={initial?.target}>
              {Object.entries(all).map(([id, g]) => (
                <option key={id} value={id}>
                  {g.name}
                </option>
              ))}
              {data.catalog.map((a) => (
                <option key={a.title}>{a.title}</option>
              ))}
            </select>
            <div className="fields">
              {(['period', 'limit', 'unit'] as const).map((key) => (
                <select
                  name={key}
                  aria-label={
                    {
                      period: 'Период',
                      limit: 'Ограничение',
                      unit: 'Единица измерения',
                    }[key]
                  }
                  key={key}
                  defaultValue={initial?.[key]}
                >
                  {goal.shape[key].options.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              ))}
              <input
                type="number"
                min={1}
                required
                name="amount"
                aria-label="Количество"
                placeholder="Количество"
                defaultValue={initial?.amount}
              />
            </div>
            <AppearancePicker value={initial} fallback="Target" />
            <button className="primary">{initial ? 'Сохранить цель' : 'Добавить цель'}</button>
            {initial && (
              <button
                className="danger"
                type="button"
                onClick={async () => {
                  if (
                    !confirm(
                      'Удалить цель «' + (all[initial.target]?.name ?? initial.target) + '»?',
                    )
                  )
                    return
                  await update((d) => {
                    d.goals = d.goals.filter((g) => g.id !== initial.id)
                  })
                  setDraft(undefined)
                }}
              >
                Удалить цель
              </button>
            )}
          </form>
        </Modal>
      )}
    </section>
  )
}

function PlanEditor({
  data,
  date,
  edit,
  close,
}: {
  data: Journal
  date: string
  edit?: Plan
  close: () => void
}) {
  const [choice, choose] = useState(
    edit?.task || (!edit?.habit && edit?.name) || data.catalog[0]?.title || data.tasks[0]?.id || '',
  )
  const [habit, toggle] = useState(edit?.habit ?? !choice)
  const repeating = edit && edit.repeat !== 'Один раз'
  const [series, setSeries] = useState(false)
  const single = repeating && !series
  return (
    <form
      data-editor
      className="stack panel box"
      onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const [h, m] = String(fd.get('start')).split(':').map(Number)
        const task = data.tasks.find((t) => t.id === choice)
        if (habit && !String(fd.get('name')).trim()) return
        const row = plan.parse({
          ...readAppearance(fd),
          id: edit && !single ? edit.id : crypto.randomUUID(),
          start: h * 60 + m,
          minutes: Number(fd.get('minutes')),
          repeat: single ? 'Один раз' : fd.get('repeat'),
          task: habit ? '' : (task?.id ?? ''),
          name: habit ? String(fd.get('name')).trim() : (task?.title ?? choice),
          habit,
          date: fd.get('date'),
          done: [],
          skip: [],
        })
        await update((d) => savePlan(d, row, edit && single ? { id: edit.id, date } : undefined))
        close()
      }}
    >
      <AppearancePicker value={edit} fallback="Calendar" />
      <h2>{edit ? 'Изменить блок плана' : 'Добавить в план'}</h2>
      {repeating && (
        <label>
          Применить изменения
          <select
            value={series ? 'series' : 'once'}
            onChange={(e) => setSeries(e.target.value === 'series')}
          >
            <option value="once">Только на эту дату</option>
            <option value="series">Ко всей серии</option>
          </select>
        </label>
      )}
      <label className="choice">
        <input
          type="checkbox"
          disabled={!data.tasks.length && !data.catalog.length}
          checked={habit}
          onChange={(e) => toggle(e.target.checked)}
        />
        Привычка
      </label>
      {habit ? (
        <input
          name="name"
          required
          pattern=".*\S.*"
          defaultValue={edit?.name}
          placeholder="Название привычки"
        />
      ) : (
        <label>
          Занятие или задача
          <select required value={choice} onChange={(e) => choose(e.target.value)}>
            {!choice && <option value="">Сначала создайте занятие или задачу</option>}
            {data.catalog.map((a) => (
              <option key={a.title}>{a.title}</option>
            ))}
            {data.tasks.map((t) => (
              <option value={t.id} key={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="fields">
        <label>
          {series ? 'Начало серии' : 'Дата'}
          <input
            key={String(series)}
            type="date"
            name="date"
            defaultValue={series ? edit?.date : date}
            required
          />
        </label>
        <label>
          Начало
          <input type="time" name="start" defaultValue={hhmm(edit?.start ?? 540)} required />
        </label>
        <label>
          Минут
          <input
            type="number"
            name="minutes"
            min="1"
            max="1440"
            defaultValue={edit?.minutes ?? 30}
            required
          />
        </label>
        <label>
          Повтор
          <select
            key={String(habit) + series}
            disabled={!!single}
            name="repeat"
            defaultValue={series ? edit?.repeat : habit && !edit ? 'Ежедневно' : 'Один раз'}
          >
            {plan.shape.repeat.options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-3">
        <button className="primary">Сохранить</button>
        <button type="button" className="secondary" onClick={close}>
          Отмена
        </button>
        {edit && single && (
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (
                !confirm(
                  'Убрать «' +
                    edit.name +
                    '» из плана на ' +
                    date +
                    '? Остальная серия сохранится.',
                )
              )
                return
              await update((d) => {
                const row = d.plans.find((p) => p.id === edit.id)
                if (row) skipOccurrence(row, date)
              })
              close()
            }}
          >
            Убрать на эту дату
          </button>
        )}
        {edit && (
          <button
            type="button"
            className="danger"
            onClick={async () => {
              if (
                confirm(
                  repeating
                    ? 'Удалить всю серию из плана?'
                    : 'Удалить «' + edit.name + '» из плана?',
                )
              ) {
                await update((d) => (d.plans = d.plans.filter((p) => p.id !== edit.id)))
                close()
              }
            }}
          >
            {repeating ? 'Удалить серию' : 'Удалить блок'}
          </button>
        )}
      </div>
    </form>
  )
}

type Block = {
  name: string
  start: number
  end: number
  color: string
  action?: () => void
}
function Ruler({ planned, actual, date }: { planned: Block[]; actual: Block[]; date: string }) {
  const [full, set] = useState(false)
  const all = [...planned, ...actual]
  const first = full
    ? 0
    : Math.max(0, Math.floor(Math.min(9 * 60, ...all.map((x) => x.start)) / 60))
  const last = full
    ? 24
    : Math.min(24, Math.ceil(Math.max(17 * 60, ...all.map((x) => x.end)) / 60) + 1)
  const columns = [lanes(planned), lanes(actual)]
  const now = minutesOfDay(new Date())
  return (
    <>
      <div className="heading">
        <h2 className="flex gap-2 items-center">
          <Clock3 size={18} />
          Расписание
        </h2>
        <button className="link" onClick={() => set(!full)}>
          {full ? 'Свернуть' : 'Все 24 часа'}
        </button>
      </div>
      <Hint
        short="План — намеченные дела; факт — записанное время."
        detailed="План показывает намеченные занятия, а факт — записанные отрезки времени. Нажмите на доступный блок, чтобы открыть его."
      />
      <div className="schedule calendar-ruler" key={date + full}>
        <div
          className="axis"
          style={{
            minWidth: 52 + columns.reduce((s, c) => s + c.count * 122, 0),
          }}
        >
          <div className="scale-head">
            <span /> <b className="calendar-plan-label">План</b>
            <b className="calendar-fact-label">Факт</b>
          </div>
          <div className="scale-body" style={{ height: (last - first) * 90 }}>
            {Array.from({ length: last - first + 1 }, (_, i) => (
              <div className="hour" key={i} style={{ top: i * 90 }}>
                <span>{first + i === 24 ? '24:00' : hhmm((first + i) * 60)}</span>
              </div>
            ))}
            {columns.map(({ rows, count }, col) => (
              <div
                className={'track ' + (col === 0 ? 'calendar-plan-track' : 'calendar-fact-track')}
                key={col}
              >
                {rows.map(({ name, start, end, color, action, lane }, i) => {
                  const times = hhmm(start) + ' – ' + (end === 1440 ? '24:00' : hhmm(end))
                  return (
                    <button
                      key={i}
                      className={'block-time ' + (end - start < 20 ? 'short' : '')}
                      onClick={action}
                      disabled={!action}
                      aria-label={name + ' ' + times}
                      title={name + ' · ' + times}
                      style={{
                        top: (start - first * 60) * 1.5,
                        height: Math.max(22, (end - start) * 1.5 - 2),
                        left: (lane / count) * 100 + '%',
                        width: 100 / count + '%',
                        borderColor: color,
                        background: 'color-mix(in srgb,' + color + ' 14%,var(--panel))',
                      }}
                    >
                      <small>{times}</small>
                      <b>{name}</b>
                    </button>
                  )
                })}
              </div>
            ))}
            {date === today() && now > first * 60 && now < last * 60 && (
              <div className="now-line" style={{ top: (now - first * 60) * 1.5 }} />
            )}
          </div>
        </div>
      </div>
    </>
  )
}

export default function Calendar({
  data,
  edit,
  start,
  date,
  set,
}: {
  date: string
  set: (date: string) => void
  data: Journal
  edit: (e: Entry) => void
  start: (a: Activity) => void
}) {
  const options = useMemo(() => timerTasks(data), [data])
  const [draft, show] = useState<Plan | 'new'>()
  const editing = useEditing()
  const [editDay, setEditDay] = useState(false)
  const [occurrence, selectOccurrence] = useState(date)
  function modify(p: Plan, day = date) {
    selectOccurrence(day)
    show(p)
  }
  useEffect(() => {
    if (draft) window.scrollTo(0, 0)
  }, [draft])
  const from = Date.parse(date + 'T00:00'),
    to = Date.parse(shift(date, 1) + 'T00:00')
  const rows = clip(data.entries, from, to)
  const plans = data.plans.filter((p) => occurs(p, date)).sort((a, b) => a.start - b.start)
  const planned = [
    ...plans,
    ...data.plans.filter((p) => occurs(p, shift(date, -1)) && p.start + p.minutes > 1440),
  ].map((p, i) => ({
    name: p.name,
    start: i >= plans.length ? 0 : p.start,
    end: i >= plans.length ? p.start + p.minutes - 1440 : Math.min(1440, p.start + p.minutes),
    color: p.color ?? '#7868f5',
    action: editing ? () => modify(p, i >= plans.length ? shift(date, -1) : date) : undefined,
  }))
  const actual = rows.flatMap((row) =>
    row.intervals.map(([a, b]) => ({
      name:
        Object.keys(row.links ?? {})
          .map((id) => data.tasks.find((t) => t.id === id)?.title)
          .filter(Boolean)
          .join(', ') || row.activity.title,
      start: minutesOfDay(new Date(a)),
      end: b === to ? 1440 : minutesOfDay(new Date(b)),
      color: row.activity.color ?? groupOf(row.activity).color,
      action: () => edit(data.entries.find((e) => e.id === row.id)!),
    })),
  )
  for (const t of unfinished(data)) {
    for (const [a, b] of t.intervals) {
      const end = Math.min(b ?? Date.now(), to)
      if (a >= to || end <= from) continue
      actual.push({
        name: t.activity.title + (b ? ' · Пауза' : ' · Идёт'),
        start: minutesOfDay(new Date(Math.max(from, a))),
        end: end === to ? 1440 : minutesOfDay(new Date(end)),
        color: t.activity.color ?? groupOf(t.activity).color,
        action: () => {
          location.hash = '/'
        },
      })
    }
  }
  const day = data.days.find((d) => d.date === date)
  return (
    <div className="stack">
      <div className="calendar-date-controls">
        <div className="calendar-date-switch">
          <button
            className="round"
            aria-label="Предыдущий день"
            onClick={() => set(shift(date, -1))}
          >
            <ChevronLeft />
          </button>
          <input
            style={{ width: 157 }}
            aria-label="Дата календаря"
            type="date"
            value={date}
            onChange={(e) => {
              if (e.target.value) set(e.target.value)
              show(undefined)
            }}
          />
          <button className="round" aria-label="Следующий день" onClick={() => set(shift(date, 1))}>
            <ChevronRight />
          </button>
          <button className="link" onClick={() => set(today())}>
            Сегодня
          </button>
        </div>
        <div className="calendar-date-actions">
          {editing && !day && (
            <button className="link" onClick={() => setEditDay(true)}>
              Добавить данные сна
            </button>
          )}
          {editing && (
            <button className="primary ml-auto" onClick={() => show('new')}>
              <CalendarDays size={16} />
              Добавить в план
            </button>
          )}
        </div>
      </div>
      {editing && editDay && (
        <Modal title={day ? 'Изменить запись дня' : 'Записать сон'} close={() => setEditDay(false)}>
          <DayForm
            data={data}
            calendarDate={date}
            close={(next) => {
              setEditDay(false)
              if (next) set(next)
            }}
          />
        </Modal>
      )}
      {editing && draft && (
        <PlanEditor
          key={String(draft === 'new' ? 'new' : draft.id)}
          data={data}
          date={draft === 'new' ? date : occurrence}
          edit={draft === 'new' ? undefined : draft}
          close={() => show(undefined)}
        />
      )}
      {day && (
        <div className="panel box heading flex-wrap">
          <span>
            Подъём {day.woke.slice(-5)} · Сон {day.sleep === undefined ? '—' : duration(day.sleep)}{' '}
            · Отбой {day.end.slice(-5) || '—'}
          </span>
          {editing && (
            <button className="link" onClick={() => setEditDay(true)}>
              Изменить запись дня
            </button>
          )}
        </div>
      )}
      <section className="panel box">
        <Ruler planned={planned} actual={actual} date={date} />
        <div className="calendar-totals mt-4">
          <div className="calendar-plan-total">
            <small>План · </small>
            <b>{duration(planned.reduce((s, p) => s + p.end - p.start, 0))}</b>
          </div>
          <div className="calendar-fact-total">
            <small>Факт · </small>
            <b>{duration(Math.round(rows.reduce((s, e) => s + e.duration, 0)))}</b>
          </div>
        </div>
      </section>
      {plans.length > 0 && (
        <section className="panel box">
          <h2>Задачи и привычки</h2>
          {plans.map((p) => {
            const a = options.get(p.task)?.item
            return (
              <div key={p.id} className="entry">
                <input
                  type="checkbox"
                  aria-label={p.name}
                  disabled={!editing}
                  checked={p.done.includes(date)}
                  onChange={() =>
                    update((d) => {
                      const row = d.plans.find((x) => x.id === p.id)!
                      row.done = row.done.includes(date)
                        ? row.done.filter((day) => day !== date)
                        : [...row.done, date]
                    })
                  }
                />
                <button className="grow text-left" disabled={!editing} onClick={() => modify(p)}>
                  <Mark item={p} />
                  {hhmm(p.start)} · {p.name}
                  <small>{p.repeat}</small>
                </button>
                {a && (
                  <button className="link" disabled={!hasOpenDay(data)} onClick={() => start(a)}>
                    {unfinished(data).some((timer) => sameActivity(timer.activity, a))
                      ? 'Продолжить'
                      : 'Начать'}
                  </button>
                )}
              </div>
            )
          })}
        </section>
      )}
      <Timeline
        entries={rows.map((e) => ({ ...e, duration: Math.round(e.duration) }))}
        edit={(row) => edit(data.entries.find((e) => e.id === row.id)!)}
      />
      <Goals data={data} date={date} />
    </div>
  )
}
