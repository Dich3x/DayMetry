import { Temporal } from 'temporal-polyfill'
import {
  canStartDay,
  deviceTimeZone,
  hasOpenDay,
  local,
  localInstant,
  today,
  zonedTime,
} from './day'
import type { Journal } from './schema'
import { selectedTimers } from './intervals'
import { closeDayTimers, syncPomodoro, togglePause, unfinished } from './timer'

export type DaySchedule = Pick<Journal, 'morning' | 'evening' | 'autoEnd' | 'timeZone'>
export type DayReminder = { kind: 'morning' | 'evening'; at: string; title: string }

// Anchor the schedule to the actual wake-up, even if the user has since changed zones.
function afterWake(wake: number, time: string, zone: string) {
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
  const end = afterWake(
    localInstant(day.woke, day.zone),
    data.autoEnd,
    data.timeZone || deviceTimeZone(),
  )
  if (end <= now) return end
}

export function dayReminder(data: Journal, now: number): DayReminder | undefined {
  const day = data.days.at(-1)
  const zone = data.timeZone || deviceTimeZone()
  if (day && !day.end) {
    if (!data.evening || dueDayEnd(data, now) !== undefined) return
    const time = afterWake(localInstant(day.woke, day.zone), data.evening, zone)
    if (time <= now)
      return { kind: 'evening', at: local(new Date(time), zone), title: 'Пора завершить день' }
    return
  }
  if (!data.morning || !canStartDay(data, now)) return
  const date = today(new Date(now), zone)
  const time = localInstant(date + 'T' + data.morning, zone)
  if (time <= now)
    return { kind: 'morning', at: local(new Date(time), zone), title: 'Пора начать день' }
}

// Old journals and restored backups can have a running timer without an open day.
// Keep it resumable without inventing a day or counting past a missed bedtime.
export function pauseOutsideDay(data: Journal, now: number) {
  if (hasOpenDay(data)) return
  for (const t of selectedTimers(data)) {
    const last = t.intervals.at(-1)
    if (last?.[1] !== null) continue
    const cutoff = data.autoEnd
      ? afterWake(last[0], data.autoEnd, data.timeZone || deviceTimeZone())
      : now
    const end = Math.min(now, cutoff)
    if (t === data.timer) syncPomodoro(data, end)
    togglePause(data, end, t.id)
  }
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
