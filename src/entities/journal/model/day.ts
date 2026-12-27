import { Temporal } from 'temporal-polyfill'
import { z } from 'zod'
import type { Journal } from './schema'

export function deviceTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

export const timeZoneName = z
  .string()
  .min(1)
  .refine((value) => {
    try {
      Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(value)
      return true
    } catch {
      return false
    }
  })

export const daySchema = z.object({
  date: z.string(),
  woke: z.string(),
  bed: z.string(),
  asleep: z.string(),
  end: z.string(),
  autoEnded: z.boolean().optional(),
  sleep: z.number().nonnegative().optional(),
  // Old backups allowed arbitrary browser zone names. Empty means device time.
  zone: z.string().pipe(timeZoneName.catch('')),
  endZone: timeZoneName.optional(),
})

export function zonedTime(ms: number, zone: string) {
  return Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone || deviceTimeZone())
}

export function local(when = new Date(), zone = '') {
  if (zone) return zonedTime(when.getTime(), zone).toPlainDateTime().toString({ smallestUnit: 'minute' })
  return new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
export function today(when = new Date(), zone = '') {
  return local(when, zone).slice(0, 10)
}

export function hasOpenDay(data: Journal) {
  const day = data.days.at(-1)
  return !!day && !day.end
}

export function canStartDay(data: Journal, now = Date.now()) {
  const last = data.days.at(-1)
  return !last || (!!last.end && last.date < today(new Date(now), data.timeZone))
}

export function localInstant(value: string, zone: string) {
  if (!zone) return Date.parse(value)
  try {
    return Temporal.PlainDateTime.from(value).toZonedDateTime(zone).epochMilliseconds
  } catch {
    // Incomplete form values and old, malformed dates cannot trigger an automatic action.
    return NaN
  }
}

export function sleepMinutes(start: string, end: string, zone = '') {
  return Math.round((localInstant(end, zone) - localInstant(start, zone)) / 60000)
}
