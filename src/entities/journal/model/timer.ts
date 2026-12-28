import { timerTasks, type TimerTask } from './tasks'
import { type Activity, type Journal } from './schema'
import { minutesOfDay } from './activities'
import { hasOpenDay, today } from './day'
import { latest } from './survey'
import { positionAt } from './pomodoro'
import { intervalTime, unfinished, type Timer } from './intervals'
export { intervalTime, unfinished, type Timer } from './intervals'

export function sameActivity(a: Activity, b: Activity) {
  return a.taskId || b.taskId
    ? a.taskId === b.taskId
    : a.id && b.id
      ? a.id === b.id
      : a.title === b.title
}

export function matchesTimer(t: Timer, target: Activity | string) {
  return typeof target === 'string' ? t.id === target : sameActivity(t.activity, target)
}

export function timerStart(t: Timer) {
  return t.carry?.startedAt ?? t.intervals[0][0]
}

export function elapsed(t: Timer, now: number) {
  return (t.carry?.elapsedMs ?? 0) + intervalTime(t.intervals, now)
}

export function currentStep(t: Timer, now: number) {
  const plan = t.activity.pomodoro
  if (plan) return positionAt(plan, elapsed(t, now), t.step)
}

export function belowMinimum(t: Timer, now: number) {
  const step = currentStep(t, now)
  if (step) return !step.complete && step.elapsedMs < (step.current.minMinutes ?? 0) * 60000
  return elapsed(t, now) < (t.activity.minMinutes ?? 0) * 60000
}

export function reachedMaximum(t: Timer, now: number) {
  return t.activity.minutes !== null && elapsed(t, now) >= t.activity.minutes * 60000
}

export function timerClock(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export function begin(d: Journal, a: Activity, now: number) {
  if (!hasOpenDay(d) || d.timer || d.pending || !a.taskId) return
  const option = timerTasks(d).get(a.taskId)
  if (option && !d.pausedTimers.some((t) => matchesTimer(t, a))) startTask(d, option, now)
}

function startTask(d: Journal, { task, item }: TimerTask, now: number) {
  if (task.status === 'В планах') task.status = 'В работе'
  d.timer = {
    id: crypto.randomUUID(),
    activity: structuredClone(item),
    intervals: [[now, null]],
    notified: false,
  }
}

// Recheck the live cursor in the write transaction so only one tab announces a change.
export function syncPomodoro(d: Journal, now: number) {
  const t = d.timer
  if (!t) return
  const step = currentStep(t, now)
  if (!step || step.index === (t.step?.index ?? 0)) return
  if (step.complete) {
    finish(d, now, t.id)
    return 'Завершено · ' + t.activity.title
  }
  t.step = { index: step.index, startMs: step.startMs }
  return 'Круг ' + step.round + ' из ' + step.repeats + ' · ' + step.current.title
}

export function advanceStep(d: Journal, id: string, index: number, now: number) {
  const t = d.timer
  if (!t || t.id !== id) return
  const step = currentStep(t, now)
  if (!step || step.complete || step.index !== index) return
  if (!step.next) finish(d, now, id)
  else t.step = { index: index + 1, startMs: elapsed(t, now) }
}

export function togglePause(d: Journal, now: number) {
  const t = d.timer
  if (!t) return
  const last = t.intervals.at(-1)!
  if (last[1] === null) last[1] = Math.max(last[0], now)
  else if (hasOpenDay(d) && !d.pending && timerTasks(d).has(t.activity.taskId ?? ''))
    t.intervals.push([now, null])
}

// Validate against the live hierarchy before pausing or displacing another timer.
export function switchTimer(d: Journal, target: Activity | string, now: number) {
  if (!hasOpenDay(d) || d.pending) return
  const session = unfinished(d).find((t) => matchesTimer(t, target))
  const id = typeof target === 'string' ? session?.activity.taskId : target.taskId
  const option = id && timerTasks(d).get(id)
  if (!option) return
  syncPomodoro(d, now)
  if (d.pending) return
  if (session && session === d.timer) {
    if (session.intervals.at(-1)![1] !== null) togglePause(d, now)
    return
  }
  if (session && !d.pausedTimers.includes(session)) return
  parkCurrent(d, now)
  if (session) {
    d.pausedTimers.splice(d.pausedTimers.indexOf(session), 1)
    session.intervals.push([now, null])
    d.timer = session
  } else startTask(d, option, now)
}

// Older journals and edits to the task tree can leave a timer without a runnable task.
// Preserve its intervals and survey for an explicit stop in the unfinished list.
export function parkUnavailableTimer(d: Journal, now: number) {
  const t = d.timer
  if (!t || timerTasks(d).has(t.activity.taskId ?? '')) return
  syncPomodoro(d, now)
  parkCurrent(d, now)
}

function parkCurrent(d: Journal, now: number) {
  const t = d.timer
  if (!t) return
  const last = t.intervals.at(-1)!
  if (last[1] === null) last[1] = Math.max(last[0], now)
  d.pausedTimers.unshift(t)
  delete d.timer
}

export function ask(d: Journal, id: string, a: Activity) {
  const form = a.template && latest(d.templates).find((t) => t.id === a.template)
  if (!form) return
  const ref = { id, version: form.version }
  if (!d.pending) d.pending = ref
  else {
    d.pending.queue ??= []
    d.pending.queue.push(ref)
  }
}

export function advanceSurvey(d: Journal, now: number) {
  const pending = d.pending
  if (!pending) return
  const nextSurvey = pending.queue?.shift()
  if (nextSurvey) {
    Object.assign(pending, nextSurvey)
    return
  }
  delete d.pending
  // Earlier versions saved a delayed start alongside the survey.
  if (pending.next) switchTimer(d, pending.next, now)
}

// Save just the intervals since the previous day end. A parked timer may have none.
function recordIntervals(d: Journal, t: Timer, now: number, reason: 'session' | 'task' | 'day') {
  const last = t.intervals.at(-1)
  // On late wake-up the last timed step may have ended before now or the scheduled day end.
  const step = currentStep(t, now)
  const excess = step?.complete ? elapsed(t, now) - step.startMs : 0
  if (last?.[1] === null) last[1] = Math.max(last[0], now - excess)
  const ms = intervalTime(t.intervals, now)
  if (!ms && (reason !== 'session' || t.carry)) {
    // The last day's entry may have been deleted while the timer was parked.
    return d.entries.find((e) => e.id === t.carry?.entryId)?.id
  }
  const start = new Date(t.intervals[0][0])
  const id = crypto.randomUUID()
  d.entries.push({
    id,
    date: today(start),
    start: minutesOfDay(start),
    duration: Math.max(1, Math.round(ms / 60000)),
    activity: structuredClone(t.activity),
    links: t.activity.taskId
      ? { [t.activity.taskId]: reason === 'task' ? 'Готово' : 'В работе' }
      : undefined,
    intervals: t.intervals,
  })
  return id
}

export function finish(
  d: Journal,
  now: number,
  timerId = d.timer?.id,
  reason: 'session' | 'task' = 'session',
) {
  const t = unfinished(d).find((item) => item.id === timerId)
  if (!t) return
  const id = recordIntervals(d, t, now, reason)
  if (id && reason === 'session') ask(d, id, t.activity)
  if (t === d.timer) delete d.timer
  else d.pausedTimers = d.pausedTimers.filter((item) => item !== t)
  return id
}

export function hasUnfinishedActivities(d: Journal) {
  return unfinished(d).some((t) => !t.activity.taskId)
}

export function closeDayTimers(d: Journal, end: number) {
  // A Pomodoro that ran out before bedtime finishes at its own deadline.
  syncPomodoro(d, end)
  for (const t of unfinished(d)) {
    if (!t.activity.taskId) {
      finish(d, end, t.id)
      continue
    }
    if (!t.intervals.length) continue
    const entryId = recordIntervals(d, t, end, 'day')
    t.carry = { startedAt: timerStart(t), elapsedMs: elapsed(t, end), entryId }
    t.intervals = []
    if (t === d.timer) {
      d.pausedTimers.unshift(t)
      delete d.timer
    }
  }
  if (d.pending) delete d.pending.next
}
