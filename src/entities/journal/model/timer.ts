import { type Activity, type Journal } from './schema'
import { minutesOfDay } from './activities'
import { today } from './day'
import { latest } from './survey'
export type Timer = NonNullable<Journal['timer']>
export function elapsed(t: Timer, now: number) {
  return t.intervals.reduce((sum, [start, end]) => sum + Math.max(0, (end ?? now) - start), 0)
}
export function begin(d: Journal, a: Activity, now: number) {
  if (d.timer || d.pending) return
  d.timer = { activity: a, intervals: [[now, null]], notified: false }
}
export function pauseTimer(t: Timer, now: number) {
  const last = t.intervals.at(-1)!
  if (last[1] === null) last[1] = now
  else t.intervals.push([now, null])
}
export function ask(d: Journal, id: string, a: Activity, next?: Activity) {
  const form = a.template && latest(d.templates).find((t) => t.id === a.template)
  if (form) d.pending = { id, version: form.version, next }
}
export function finish(d: Journal, now: number, next?: Activity) {
  const t = d.timer
  if (!t) return
  const last = t.intervals.at(-1)!
  if (last[1] === null) last[1] = now
  const start = new Date(t.intervals[0][0])
  const id = crypto.randomUUID()
  d.entries.push({
    id,
    date: today(start),
    start: minutesOfDay(start),
    duration: Math.max(1, Math.round(elapsed(t, now) / 60000)),
    activity: t.activity,
    links: t.activity.taskId ? { [t.activity.taskId]: 'В работе' } : undefined,
    intervals: t.intervals,
  })
  ask(d, id, t.activity, next)
  delete d.timer
  if (next && !d.pending) begin(d, next, now)
}
