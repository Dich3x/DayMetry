import { local, today } from './day'
import { shift } from './plans'
import type { Journal } from './schema'
import { finish, unfinished } from './timer'

export type DaySchedule = Pick<Journal, 'morning' | 'evening' | 'autoEnd'>
export type DayReminder = { kind: 'morning' | 'evening'; at: string; title: string }

// Use the first local occurrence after wake-up, including the following night.
function afterWake(woke: string, time: string) {
  const date = woke.slice(0, 10)
  return (time <= woke.slice(11, 16) ? shift(date, 1) : date) + 'T' + time
}

export function dueDayEnd(data: Journal, now: number) {
  const day = data.days.at(-1)
  if (!day || day.end || !data.autoEnd) return
  const end = Date.parse(afterWake(day.woke, data.autoEnd))
  if (end <= now) return end
}

export function dayReminder(data: Journal, now: number): DayReminder | undefined {
  const day = data.days.at(-1)
  if (day && !day.end) {
    if (!data.evening || dueDayEnd(data, now) !== undefined) return
    const at = afterWake(day.woke, data.evening)
    if (Date.parse(at) <= now) return { kind: 'evening', at, title: 'Пора завершить день' }
    return
  }
  const date = today(new Date(now))
  if (!data.morning || (day && day.date >= date)) return
  const at = date + 'T' + data.morning
  if (Date.parse(at) <= now) return { kind: 'morning', at, title: 'Пора начать день' }
}

export function autoEndDay(data: Journal, now: number, justEnabled = false) {
  const due = dueDayEnd(data, now)
  if (due === undefined) return
  const day = data.days.at(-1)!
  // Never backdate a new setting or cut off activity recorded after the deadline.
  const timers = unfinished(data)
  const changedAfter = timers.some((timer) => {
    const [start, stop] = timer.intervals.at(-1)!
    return (stop ?? start) > due
  })
  const end = justEnabled || changedAfter ? now : due
  for (const timer of timers) finish(data, end, timer.id)
  if (data.pending) delete data.pending.next
  day.end = local(new Date(end))
  day.autoEnded = true
}

export function saveDaySchedule(data: Journal, schedule: DaySchedule, now: number) {
  const changed = data.autoEnd !== schedule.autoEnd
  Object.assign(data, schedule)
  autoEndDay(data, now, changed)
}
