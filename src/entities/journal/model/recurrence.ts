import { Temporal } from 'temporal-polyfill'
import { z } from 'zod'

export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

const frequency = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('daily') }),
  z.object({
    kind: z.literal('intraday'),
    times: z
      .array(z.iso.time({ precision: -1 }))
      .min(2)
      .max(1440)
      .refine((times) => times.every((t, i) => !i || times[i - 1] < t)),
  }),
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
      start: z.iso.date().optional(),
      from: z.iso.date(),
      slot: z.int().nonnegative().optional(),
      limit: z.int().positive().nullable(),
      created,
    })
    .refine((r) => r.limit === null || r.created <= r.limit),
])

export type TaskRepeat = z.infer<typeof taskRepeat>
export type AutoRepeat = Extract<TaskRepeat, { mode: 'auto' }>
export type Frequency = AutoRepeat['frequency']

export function nextDay(date: string) {
  return Temporal.PlainDate.from(date).add({ days: 1 }).toString()
}

// Divide each calendar period into equal slots, beginning on Monday or the first of the month.
function slots(frequency: Frequency, date: Temporal.PlainDate) {
  if (frequency.kind === 'daily') return 1
  if (frequency.kind === 'intraday') return frequency.times.length
  if (frequency.kind === 'weekdays') return Number(frequency.days.includes(date.dayOfWeek))
  const weekly = frequency.kind === 'weekly'
  const length = weekly ? 7 : date.daysInMonth
  const day = weekly ? date.dayOfWeek : date.day
  const n = frequency.times
  return Math.ceil((day * n) / length) - Math.ceil(((day - 1) * n) / length)
}

export function exhausted(rule: AutoRepeat) {
  return rule.limit !== null && rule.created >= rule.limit
}

export type Occurrence = { date: string; slot: number; time?: string; last: boolean }

// Keep this lazy even for a series with no end. Iteration is bounded by the preview or lookup.
export function* occurrences(rule: AutoRepeat, through?: string): Generator<Occurrence> {
  if (exhausted(rule) || (through && rule.from > through)) return
  let date = Temporal.PlainDate.from(rule.from)
  let remaining = (rule.limit ?? Infinity) - rule.created
  while (remaining > 0) {
    const iso = date.toString()
    if (date.year > 9999 || (through && iso > through)) return
    const count = slots(rule.frequency, date)
    for (let i = iso === rule.from ? (rule.slot ?? 0) : 0; i < count && remaining; i++) {
      const time = rule.frequency.kind === 'intraday' ? rule.frequency.times[i] : undefined
      yield { date: iso, slot: i, time, last: i === count - 1 }
      remaining--
    }
    date = date.add({ days: 1 })
  }
}

// Scan back only to the most recent matching day. Even a monthly rule has a slot on the first.
export function nextOccurrence(rule: AutoRepeat, today: string, previewFuture: boolean) {
  if (exhausted(rule)) return
  if (rule.from >= today) return occurrences(rule, previewFuture ? undefined : today).next().value
  let day = Temporal.PlainDate.from(today)
  if (!previewFuture) {
    while (day.toString() > rule.from && !slots(rule.frequency, day))
      day = day.subtract({ days: 1 })
  }
  const from = day.toString()
  const cursor = from === rule.from ? rule : { ...rule, from, slot: undefined }
  return occurrences(cursor, previewFuture ? undefined : today).next().value
}

export function* repeatDates(rule: AutoRepeat, through?: string) {
  for (const item of occurrences(rule, through)) yield item.date
}

export function advanceRepeat(rule: AutoRepeat, date: string, slot = 0) {
  rule.start ??= rule.from
  rule.from = date
  if (slot) rule.slot = slot
  else delete rule.slot
}

export function repeatDateLabel(date: string) {
  return date.split('-').reverse().join('.')
}

export function occurrenceLabel(item: Occurrence) {
  return repeatDateLabel(item.date) + (item.time ? ' в ' + item.time : '')
}

export function repeatLabel(rule: TaskRepeat, paused = false) {
  if (rule.mode === 'manual') return 'Вручную · создано повторов ' + rule.created
  const f = rule.frequency
  const name =
    f.kind === 'daily'
      ? 'Каждый день'
      : f.kind === 'intraday'
        ? 'Ежедневно в ' + f.times.join(', ')
        : f.kind === 'weekdays'
          ? f.days.map((d) => weekdays[d - 1]).join(', ')
          : f.times + (f.kind === 'weekly' ? ' в неделю' : ' в месяц')
  const next = !paused && occurrences(rule).next().value
  return [
    name,
    'Повторы ' + rule.created + (rule.limit === null ? ' · без ограничений' : ' из ' + rule.limit),
    next && 'Далее ' + occurrenceLabel(next),
  ]
    .filter(Boolean)
    .join(' · ')
}
