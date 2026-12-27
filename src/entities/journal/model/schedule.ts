import { Temporal } from 'temporal-polyfill'
import { deviceTimeZone, local, localInstant, today, zonedTime } from './day'
import type { Journal } from './schema'
import { closeDayTimers, unfinished } from './timer'

export type DaySchedule = Pick<Journal, 'morning' | 'evening' | 'autoEnd' | 'timeZone'>
export type DayReminder = { kind: 'morning' | 'evening'; at: string; title: string }

// Anchor the schedule to the actual wake-up, even if the user has since changed zones.
function afterWake(day: Journal['days'][number], time: string, zone: string) {
  const wake = localInstant(day.woke, day.zone)
  if (!Number.isFinite(wake)) return NaN
  const date = zonedTime(wake, zone).toPlainDate()
  const target = date.toPlainDateTime(Temporal.PlainTime.from(time))
  const first = target.toZonedDateTime(zone)
  if (first.epochMilliseconds > wake) return first.epochMilliseconds
  // During a fall-back the clock may show the requested minute twice.
  const second = target.toZonedDateTime(zone, { disambiguation: 'later' })
  if (second.epochMilliseconds > wake) return second.epochMilliseconds
  return target.add({ days: 1 }).toZonedDateTime(zone).epochMilliseconds
}

export function dueDayEnd(data: Journal, now: number) {
  const day = data.days.at(-1)
  if (!day || day.end || !data.autoEnd) return
  const end = afterWake(day, data.autoEnd, data.timeZone || deviceTimeZone())
  if (end <= now) return end
}

export function dayReminder(data: Journal, now: number): DayReminder | undefined {
  const day = data.days.at(-1)
  const zone = data.timeZone || deviceTimeZone()
  if (day && !day.end) {
    if (!data.evening || dueDayEnd(data, now) !== undefined) return
    const time = afterWake(day, data.evening, zone)
    if (time <= now)
      return { kind: 'evening', at: local(new Date(time), zone), title: 'Пора завершить день' }
    return
  }
  if (!data.morning) return
  const date = today(new Date(now), zone)
  if (day && day.date >= date) return
  const time = localInstant(date + 'T' + data.morning, zone)
  if (time <= now) return { kind: 'morning', at: local(new Date(time), zone), title: 'Пора начать день' }
}

export function autoEndDay(data: Journal, now: number, justEnabled = false) {
  const due = dueDayEnd(data, now)
  if (due === undefined) return
  const day = data.days.at(-1)!
  // Never backdate a new setting or cut off activity recorded after the deadline.
  const timers = unfinished(data)
  const changedAfter = timers.some((timer) => {
    const last = timer.intervals.at(-1)
    return last && (last[1] ?? last[0]) > due
  })
  const end = justEnabled || changedAfter ? now : due
  closeDayTimers(data, end)
  const zone = data.timeZone || deviceTimeZone()
  day.end = local(new Date(end), zone)
  day.endZone = zone !== day.zone ? zone : undefined
  day.autoEnded = true
}

export function saveDaySchedule(data: Journal, schedule: DaySchedule, now: number) {
  const changed = data.autoEnd !== schedule.autoEnd || data.timeZone !== schedule.timeZone
  Object.assign(data, schedule)
  autoEndDay(data, now, changed)
}
