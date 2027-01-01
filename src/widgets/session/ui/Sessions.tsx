import { AppearancePicker } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'
import { useEditing } from '@/shared/lib/editing'
import {
  startRestriction,
  local,
  selectedTimers,
  completeData,
  assignedForms,
  removeSession,
  duration,
  memberships,
  activityFor,
  update,
  type Activity,
  type Entry,
  type Journal,
  dueDayEnd,
  pauseOutsideDay,
  elapsed,
  belowMinimum,
  currentStep,
  syncPomodoro,
  advanceStep,
  reachedMaximum,
  matchesTimer,
  timerClock,
  switchTimer,
  advanceSurvey,
  unfinished,
  finish,
  hasOpenDay,
  togglePause,
  timerTasks,
  parkUnavailableTimer,
  ask,
  hhmm,
  minutesOfDay,
  spans,
} from '@/entities/journal'
import { TaskLinks, applyLinks } from '@/features/link-tasks'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Survey, commitSurvey } from '@/features/check-in'
import { Modal } from '@/shared/ui/Modal'

type TimerAction = { id: string; index?: number; next: boolean }

export function useTimer(data: Journal) {
  const [now, tick] = useState(Date.now())
  const [switching, select] = useState<'task' | 'activity' | false>(false)
  const [pendingAction, setAction] = useState<TimerAction>()
  const [completed, setCompleted] = useState<string>()
  const t = data.timer ?? data.activityTimer
  const minute = Math.floor(Date.now() / 60000)
  const options = useMemo(() => timerTasks(data, minute * 60000), [data, minute])
  const locked = !hasOpenDay(data)
  const unavailable = useMemo(
    () =>
      (!!data.timer && !timerTasks(data, null).has(data.timer.activity.taskId ?? '')) ||
      (!!data.activityTimer && !data.catalog.some((a) => a.id === data.activityTimer?.activity.id)),
    [data],
  )
  const canResume = !t?.activity.taskId || options.has(t.activity.taskId)
  useEffect(() => {
    if (!unavailable) return
    void update((d) => {
      const now = Date.now()
      if (dueDayEnd(d, now) !== undefined) return
      if (!hasOpenDay(d)) pauseOutsideDay(d, now)
      parkUnavailableTimer(d, now)
    })
  }, [unavailable, t?.id])
  const seconds = t ? Math.floor(elapsed(t, now) / 1000) : 0
  const step = t && currentStep(t, now)
  const expired = selectedTimers(data).find(
    (s) => !s.activity.pomodoro && !s.notified && reachedMaximum(s, now),
  )
  const due = step && step.index !== (t?.step?.index ?? 0) ? t : expired
  const navigate = useNavigate()
  useEffect(() => {
    if (!t) return
    const id = setInterval(() => tick(Date.now()), 500)
    return () => clearInterval(id)
  }, [t])
  useEffect(() => {
    if (unavailable || locked || !due || dueDayEnd(data, Date.now()) !== undefined) return
    let message: string | undefined
    let completedTitle: string | undefined
    void update((d) => {
      const when = Date.now()
      const current = selectedTimers(d).find((s) => s.id === due.id)
      if (!hasOpenDay(d) || !current || dueDayEnd(d, when) !== undefined) return
      if (current.activity.pomodoro) {
        const title = current.activity.title
        message = syncPomodoro(d, when)
        if (!d.timer) completedTitle = title
      } else if (!current.notified && reachedMaximum(current, when)) {
        current.notified = true
        message = current.activity.title + ' · Пора остановиться. Таймер продолжает идти.'
      }
    }).then(async () => {
      if (completedTitle) setCompleted(completedTitle)
      if (
        message &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        'serviceWorker' in navigator
      ) {
        try {
          const registration = await navigator.serviceWorker.getRegistration()
          await registration?.showNotification(due.activity.pomodoro ? 'Помодоро' : 'Время вышло', {
            body: message,
          })
        } catch {
          // The in-app timer still shows the new step if system notifications are unavailable.
        }
      }
    })
  }, [unavailable, locked, due?.id, step?.index, t?.id])
  useEffect(() => {
    if (!t || locked) select(false)
    else setCompleted(undefined)
  }, [t?.id, locked])
  function start(target: Activity | string) {
    if (locked || data.pending) return
    const item =
      unfinished(data).find((s) => matchesTimer(s, target))?.activity ??
      (typeof target === 'string' ? undefined : target)
    if (
      !item ||
      (item.taskId ? !options.has(item.taskId) : !data.catalog.some((a) => a.id === item.id))
    )
      return
    const slot = item.taskId ? 'timer' : 'activityTimer'
    const timed = item.minutes || item.pomodoro?.steps.some((s) => s.minutes !== null)
    if (timed && 'Notification' in window && Notification.permission === 'default')
      void Notification.requestPermission()
    void update((d) => {
      if (d[slot]?.id !== data[slot]?.id || dueDayEnd(d, Date.now()) !== undefined) return
      switchTimer(d, target, Date.now())
    })
    tick(Date.now())
    select(false)
    navigate('/')
  }
  const pauseTimer = (id: string) =>
    update((d) => {
      const when = Date.now()
      if (dueDayEnd(d, when) !== undefined) return
      if (d.timer?.id === id) syncPomodoro(d, when)
      togglePause(d, when, id)
    })
  const warning =
    pendingAction &&
    unfinished(data).find(
      (s) =>
        s.id === pendingAction.id &&
        currentStep(s, now)?.index === pendingAction.index &&
        (!pendingAction.next || s.id === t?.id),
    )
  function complete({ id, index, next }: TimerAction) {
    setAction(undefined)
    void update((d) => {
      const when = Date.now()
      if (dueDayEnd(d, when) !== undefined) return
      const session = unfinished(d).find((s) => s.id === id)
      if (!session || currentStep(session, when)?.index !== index) return
      if (next && !hasOpenDay(d)) return
      if (next && index !== undefined) advanceStep(d, id, index, when)
      else finish(d, when, id)
    })
  }
  function end(id: string, next = false) {
    const session = unfinished(data).find((s) => s.id === id)
    if (!session) return
    const when = Date.now()
    const position = currentStep(session, when)
    if (position?.complete || (id === t?.id && position?.index !== step?.index)) return
    const action = { id, index: position?.index, next: next && !!position?.next }
    if (belowMinimum(session, when) || (position?.next && !next)) setAction(action)
    else complete(action)
  }
  const stop = () => t && end(t.id)
  return {
    locked,
    options,
    seconds,
    step,
    completed,
    dismissCompletion: () => setCompleted(undefined),
    next: () => t && end(t.id, true),
    start,
    active: t?.activity,
    paused: t?.intervals.at(-1)?.[1] !== null,
    pause: () => t && pauseTimer(t.id),
    pauseTimer,
    canResume,
    stop,
    end,
    switching,
    pickerLabels: {
      task: data.timer ? 'Сменить задачу' : 'Начать задачу',
      activity: data.activityTimer ? 'Сменить занятие' : 'Начать занятие',
    },
    select,
    warning,
    advancing: pendingAction?.next,
    cancelWarning: () => setAction(undefined),
    confirmWarning: () => warning && pendingAction && complete(pendingAction),
  }
}

export function EarlyFinish({ timer }: { timer: ReturnType<typeof useTimer> }) {
  const { warning, advancing, cancelWarning, confirmWarning } = timer
  if (!warning) return null
  const now = Date.now()
  const early = belowMinimum(warning, now)
  const step = currentStep(warning, now)
  const item = step?.current ?? warning.activity
  const stopSequence = step?.next && !advancing
  const title = early
    ? 'Минимум не достигнут'
    : stopSequence
      ? 'Завершить помодоро?'
      : 'Минимум достигнут'
  return (
    <Modal title={title} close={cancelWarning}>
      <div className="stack">
        <p className="[overflow-wrap:anywhere]">
          «{item.title}»{item.minMinutes && ' · минимум ' + item.minMinutes + ' мин'}
        </p>
        <p>
          Время без пауз —{' '}
          {timerClock(Math.floor((step?.elapsedMs ?? elapsed(warning, now)) / 1000))}
        </p>
        {stopSequence && (
          <p>
            Таймер «{warning.activity.title}» сохранит общее время. Оставшиеся шаги будут пропущены.
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <button className="secondary" onClick={cancelWarning}>
            Отмена
          </button>
          <button className="primary" onClick={confirmWarning}>
            {advancing ? 'Перейти дальше' : early ? 'Всё равно завершить' : 'Завершить'}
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
  const entry = completeData(data).entries.find((e) => e.id === p.id)!
  const [links, setLinks] = useState(
    entry.links ?? (entry.activity.taskId ? { [entry.activity.taskId]: 'В работе' } : {}),
  )
  return (
    <div className="stack">
      {editing && <TaskLinks data={data} initial={links} change={setLinks} />}
      <p>{entry.activity.title} · Время сохранено</p>
      {selectedTimers(data).map(
        (t) =>
          t.intervals.at(-1)?.[1] === null && (
            <small key={t.id}>Таймер «{t.activity.title}» продолжает идти.</small>
          ),
      )}
      {!!p.queue?.length && <small>Опросов после этого — {p.queue.length}</small>}
      {p.next?.taskId && timerTasks(data).has(p.next.taskId) && (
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
      <h3>{form.name}</h3>
      <Survey
        minutes={entry.duration}
        form={form}
        event={entry.activity.title}
        done={(o) =>
          update((d) => {
            if (d.pending?.id !== p.id || d.pending.version !== p.version) return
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
        {entry.activity.title} · {duration(Math.max(1, Math.round(entry.duration)))}
      </h3>
      {unfinished(data).some((t) => 'timer:' + t.id === entry.id) && (
        <small>Сессия ещё открыта. Чтобы изменить запись, остановите таймер.</small>
      )}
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
      {entry.associations
        ?.filter(
          (x) =>
            !data.tasks.some((t) => t.id === x.id) ||
            (!data.projects.some((p) => p.id === x.project) && x.project),
        )
        .map((x) => (
          <p key={x.id}>{[x.projectName, x.title, 'архив'].filter(Boolean).join(' · ')}</p>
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
      ? choices.findIndex(
          (a) => a.title === entry.activity.title && a.taskId === entry.activity.taskId,
        )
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
        let problem: string | undefined
        await update((d) => {
          const task = d.tasks.find((t) => t.id === row.activity.taskId)
          if (task && task.status === 'В планах') {
            const startAt = proposed[0][0]
            problem = startRestriction(task, local(new Date(startAt), d.timeZone))
            if (!problem && startAt > Date.now())
              problem = startRestriction(task, local(new Date(), d.timeZone))
            if (problem) return
          }
          // A concurrent task and activity may overlap. Two tasks or two activities may not.
          const conflicts = (a: Activity, intervals: [number, number | null][]) =>
            !!a.taskId === !!row.activity.taskId &&
            intervals.some(([a, b]) => proposed.some(([x, y]) => x < (b ?? Date.now()) && y > a))
          if (
            d.entries.some((e) => e.id !== row.id && conflicts(e.activity, spans(e))) ||
            unfinished(d).some((t) => conflicts(t.activity, t.intervals))
          ) {
            problem = 'В это время уже есть запись. Измените начало или длительность.'
            return
          }
          // A task reset in another tab can delete this session or detach one of its links.
          if (
            entry &&
            JSON.stringify(d.entries.find((e) => e.id === entry.id)) !== JSON.stringify(entry)
          ) {
            problem = 'Запись изменена или удалена. Закройте окно и проверьте историю.'
            return
          }
          d.entries = [...d.entries.filter((e) => e.id !== row.id), row]
          applyLinks(d, row.id, links)
          if (!entry || fd.get('again')) ask(d, row.id, row.activity)
        })
        if (problem) return warn(problem)
        close()
      }}
    >
      <label>
        Занятие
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
        <input
          type="checkbox"
          checked={personalize}
          onChange={(e) => customize(e.target.checked)}
        />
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
      {entry &&
        choices[selected] &&
        assignedForms(data.templates, choices[selected]).length > 0 && (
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
