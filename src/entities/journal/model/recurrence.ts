import { Temporal } from 'temporal-polyfill'
import { z } from 'zod'

export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

const frequency = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily') }),
  z.object({
    kind: z.literal('weekdays'),
    days: z
      .array(z.int().min(1).max(7))
      .min(1)
      .max(7)
      .refine((days) => new Set(days).size === days.length),
  }),
  z.object({ kind: z.literal('weekly'), times: z.int().positive() }),
  z.object({ kind: z.literal('monthly'), times: z.int().positive() }),
])

const created = z.int().nonnegative()
export const taskRepeat = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('manual'), created }),
  z
    .object({
      mode: z.literal('auto'),
      frequency,
      // Inclusive lower bound for the next batch, advanced in the same write as the new tasks.
      start: z.iso.date().optional(),
      from: z.iso.date(),
      limit: z.int().positive(),
      created,
    })
    .refine((r) => r.created <= r.limit),
])

export type TaskRepeat = z.infer<typeof taskRepeat>
export type AutoRepeat = Extract<TaskRepeat, { mode: 'auto' }>
export type Frequency = AutoRepeat['frequency']

export function nextDay(date: string) {
  return Temporal.PlainDate.from(date).add({ days: 1 }).toString()
}

// Divide each calendar period into equal slots, beginning on Monday or the first of the month.
// More than one slot can fall on a day (e.g. 31 repeats in February).
function slots(frequency: Frequency, date: Temporal.PlainDate) {
  if (frequency.kind === 'daily') return 1
  if (frequency.kind === 'weekdays') return Number(frequency.days.includes(date.dayOfWeek))
  const weekly = frequency.kind === 'weekly'
  const length = weekly ? 7 : date.daysInMonth
  const day = weekly ? date.dayOfWeek : date.day
  const n = frequency.times
  return Math.ceil((day * n) / length) - Math.ceil(((day - 1) * n) / length)
}

// Always use calendar dates. Adding 24 hours would skip or duplicate dates across DST changes.
export function* repeatDates(rule: AutoRepeat, through?: string) {
  if (rule.created >= rule.limit || (through && rule.from > through)) return
  let date = Temporal.PlainDate.from(rule.from)
  let remaining = rule.limit - rule.created
  while (remaining > 0) {
    const iso = date.toString()
    if (date.year > 9999 || (through && iso > through)) return
    const count = Math.min(remaining, slots(rule.frequency, date))
    for (let i = 0; i < count; i++) yield iso
    remaining -= count
    date = date.add({ days: 1 })
  }
}

export function repeatDateLabel(date: string) {
  return date.split('-').reverse().join('.')
}

export function repeatLabel(rule: TaskRepeat, paused = false) {
  if (rule.mode === 'manual') return 'Вручную · создано повторов ' + rule.created
  const f = rule.frequency
  const name =
    f.kind === 'daily'
      ? 'Каждый день'
      : f.kind === 'weekdays'
        ? f.days.map((d) => weekdays[d - 1]).join(', ')
        : f.times + (f.kind === 'weekly' ? ' в неделю' : ' в месяц')
  const next = !paused && repeatDates(rule).next().value
  return [
    name,
    'Повторы ' + rule.created + ' из ' + rule.limit,
    next && 'Далее ' + repeatDateLabel(next),
  ]
    .filter(Boolean)
    .join(' · ')
}
