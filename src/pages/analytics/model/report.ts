import {
  memberships,
  clip,
  shift,
  bounds,
  spans,
  today,
  type Measurement,
  type Journal,
  type Entry,
} from '@/entities/journal'
export function periodBounds(date: string, period: string) {
  const [first, last] = bounds(date, period)
  return [Date.parse(first + 'T00:00'), Date.parse(shift(last, 1) + 'T00:00')]
}
export function movePeriod(date: string, period: string, direction: number) {
  const [a, b] = bounds(date, period)
  return direction === 1 ? shift(b, 1) : shift(a, -1)
}
export function total(entries: Entry[]) {
  return Math.round(entries.reduce((n, e) => n + e.duration, 0))
}
export function bars(rows: Entry[], from: number, to: number) {
  const hourly = to - from <= 25 * 3600000
  const longRange = to - from > 3600 * 86400000
  const monthly = to - from > 62 * 86400000
  const buckets = []
  let cursor = from
  while (cursor < to) {
    const d = new Date(cursor)
    let next: number
    if (hourly) next = cursor + 3600000
    else if (longRange)
      next = new Date(d.getFullYear() + Math.ceil((to - from) / (365 * 86400000 * 100)), 0, 1).getTime()
    else if (monthly) next = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime()
    else next = Date.parse(shift(today(d), 1) + 'T00:00')
    if (next <= cursor) break
    const label = longRange
      ? String(d.getFullYear())
      : hourly
        ? d.toTimeString().slice(0, 5)
        : monthly
          ? today(d).slice(0, 7)
          : today(d).slice(5).split('-').reverse().join('.')
    buckets.push({ label, minutes: total(clip(rows, cursor, Math.min(next, to))) })
    cursor = next
  }
  return buckets
}
export function average(ns: number[]) {
  return ns.length ? Math.round((ns.reduce((a, b) => a + b, 0) / ns.length) * 10) / 10 : null
}
export function summarize(fields: Measurement[], rows: Entry[]) {
  return fields.flatMap(({ key, form, field, samples, scaled }) => {
    const scores = samples.map((s) => s.value).filter((v) => typeof v === 'number')
    if (!scores.length) return []
    const delta: number[] = []
    for (const entry of rows) {
      const start = spans(entry)[0][0]
      const before = samples
        .filter((s) => s.at <= start && s.at >= start - 3600000)
        .sort((a, b) => b.at - a.at)[0]
      const after = samples.find((s) => s.session === entry.id)
      if (before && after) delta.push(Number(after.value) - Number(before.value))
    }
    return [
      {
        key,
        label: [form.name, field.name, scaled ? 'из 10' : field.unit].filter(Boolean).join(' · '),
        count: scores.length,
        mean: average(scores),
        change: average(delta),
        pairs: delta.length,
      },
    ]
  })
}

export function detailsFor(metric?: Measurement, outcome?: Measurement) {
  const answers = new Map<string, number>()
  const hours = new Map<number, number[]>()
  const completion = new Map<string, number[]>()
  const outcomes = new Map(outcome?.samples.map((s) => [s.id, s.value]))
  for (const sample of metric?.samples ?? []) {
    const hour = new Date(sample.at).getHours()
    const { value, id } = sample
    if (typeof value === 'number') hours.set(hour, [...(hours.get(hour) ?? []), value])
    const keys =
      metric?.field.kind === 'Несколько вариантов' ? String(value).split(', ') : [String(value)]
    for (const key of keys) {
      answers.set(key, (answers.get(key) ?? 0) + 1)
      if (outcomes.has(id))
        completion.set(key, [...(completion.get(key) ?? []), outcomes.get(id) === 'Да' ? 100 : 0])
    }
  }
  return { answers, hours, completion }
}
export function exportRows(data: Journal, rows: Entry[]) {
  return rows.flatMap((e) =>
    spans(e).map(([a, b]) => ({
      id: e.id,
      activity: e.activity.title,
      group: e.activity.groupName || e.activity.group,
      groups: memberships(e.activity)
        .map((g) => g.name)
        .join(', '),
      start: new Date(a).toISOString(),
      end: new Date(b).toISOString(),
      seconds: (b - a) / 1000,
      tasks: Object.keys(e.links ?? {})
        .map((id) => data.tasks.find((t) => t.id === id)?.title)
        .join(', '),
      note: e.note ?? '',
    })),
  )
}
export function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return ''
  const columns = Object.keys(rows[0])
  function cell(value: unknown) {
    let text = typeof value === 'object' ? JSON.stringify(value) : String(value ?? '')
    if (typeof value === 'string' && /^[=+@\-\t\r]/.test(text)) text = "'" + text
    return '"' + text.replaceAll('"', '""') + '"'
  }
  return (
    '\uFEFF' +
    [columns, ...rows.map((row) => columns.map((c) => row[c]))]
      .map((row) => row.map(cell).join(','))
      .join('\r\n')
  )
}
