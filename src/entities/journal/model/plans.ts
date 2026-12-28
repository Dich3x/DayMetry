import { appearance } from '@/shared/lib/appearance'
import { matchesGroups } from './activities'
import { z } from 'zod'
import { type Entry, type Journal } from './schema'
import { today } from './day'
export const plan = z.object({
  ...appearance,
  id: z.string(),
  activityId: z.string().optional(),
  date: z.string(),
  start: z.number(),
  minutes: z.number().positive(),
  name: z.string(),
  task: z.string(),
  habit: z.boolean(),
  repeat: z.enum(['Один раз', 'Ежедневно', 'По будням', 'Каждую неделю', 'Каждый месяц']),
  done: z.array(z.string()),
  skip: z.array(z.string()),
})
export const goal = z.object({
  ...appearance,
  id: z.string(),
  activityId: z.string().optional(),
  target: z.string(),
  period: z.enum(['День', 'Неделя', 'Месяц']),
  unit: z.enum(['мин', 'раз']),
  limit: z.enum(['Минимум', 'Максимум']),
  amount: z.number().positive(),
})
export type Plan = z.infer<typeof plan>
export type Goal = z.infer<typeof goal>
export function savePlan(data: Journal, row: Plan, occurrence?: { id: string; date: string }) {
  if (occurrence) {
    const series = data.plans.find((p) => p.id === occurrence.id)
    if (!series || !occurs(series, occurrence.date)) throw Error('Повтор уже удалён.')
    if (series.done.includes(occurrence.date)) row.done.push(row.date)
    skipOccurrence(series, occurrence.date)
    data.plans.push(row)
    return
  }
  const previous = data.plans.find((p) => p.id === row.id)
  if (!previous) {
    data.plans.push(row)
    return
  }
  row.done = previous.repeat === 'Один раз' ? previous.done.map(() => row.date) : previous.done
  row.skip = row.repeat === 'Один раз' ? [] : previous.skip
  Object.assign(previous, row)
}

export function skipOccurrence(series: Plan, date: string) {
  if (!series.skip.includes(date)) series.skip.push(date)
  series.done = series.done.filter((day) => day !== date)
}
export function shift(date: string, n: number) {
  const d = new Date(date + 'T12:00')
  d.setDate(d.getDate() + n)
  return today(d)
}
export function bounds(date: string, period: string) {
  const d = new Date(date + 'T12:00')
  if (period === 'Неделя') {
    const first = shift(date, -((d.getDay() + 6) % 7))
    return [first, shift(first, 6)]
  }
  if (period === 'Месяц') {
    const first = date.slice(0, 7) + '-01'
    d.setMonth(d.getMonth() + 1, 0)
    return [first, today(d)]
  }
  return [date, date]
}
export function occurs(p: Plan, date: string) {
  if (p.skip.includes(date) || date < p.date) return false
  const day = new Date(date + 'T12:00').getDay()
  switch (p.repeat) {
    case 'Ежедневно':
      return true
    case 'По будням':
      return day > 0 && day < 6
    case 'Каждую неделю':
      return day === new Date(p.date + 'T12:00').getDay()
    case 'Каждый месяц':
      return date.slice(-2) === p.date.slice(-2)
    default:
      return p.date === date
  }
}
export function progress(data: Journal, g: Goal, date: string) {
  const [first, last] = bounds(date, g.period)
  const entries = data.entries.filter(
    (e) =>
      e.date &&
      e.date >= first &&
      e.date <= last &&
      (g.activityId && e.activity.id
        ? e.activity.id === g.activityId
        : e.activity.title === g.target || matchesGroups(e.activity, [g.target])),
  )
  return entries.reduce((s, e) => s + (g.unit === 'мин' ? e.duration : 1), 0)
}
export function spans(entry: Entry) {
  if (entry.intervals) return entry.intervals.map(([a, b]) => [a, b ?? a])
  const midnight = new Date((entry.date ?? today()) + 'T00:00')
  const start = midnight.setMinutes(entry.start)
  return [[start, start + entry.duration * 60000]]
}
export function clip(entries: Entry[], from: number, to: number) {
  return entries.flatMap((e) => {
    const intervals = spans(e)
      .map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as [number, number])
      .filter(([a, b]) => b > a)
    if (!intervals.length) return []
    return [{ ...e, intervals, duration: intervals.reduce((sum, [a, b]) => sum + (b - a) / 60000, 0) }]
  })
}
export function lanes<T extends { start: number; end: number }>(items: T[]) {
  const ends: number[] = []
  const rows = items
    .slice()
    .sort((a, b) => a.start - b.start)
    .map((item) => {
      const slot = ends.findIndex((x) => x <= item.start)
      const lane = slot < 0 ? ends.length : slot
      ends[lane] = Math.max(item.end, item.start + 15)
      return { ...item, lane }
    })
  return { rows, count: Math.max(1, ends.length) }
}
