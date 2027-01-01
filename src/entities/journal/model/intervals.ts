import { today } from './day'
import type { Journal, Entry } from './schema'

export type Timer = NonNullable<Journal['timer']>

export function selectedTimers(data: Journal) {
  return [data.timer, data.activityTimer].filter((t): t is Timer => !!t)
}

export function unfinished(data: Journal) {
  return [...selectedTimers(data), ...data.pausedTimers]
}

export function intervalTime(intervals: Timer['intervals'], now: number) {
  return intervals.reduce((sum, [start, end]) => sum + Math.max(0, (end ?? now) - start), 0)
}

export function spans(entry: Entry): [number, number][] {
  if (entry.intervals) return entry.intervals.map(([a, b]) => [a, b ?? a])
  const midnight = new Date((entry.date ?? today()) + 'T00:00')
  const start = midnight.setMinutes(entry.start)
  return [[start, start + entry.duration * 60000]]
}

// Merge after filtering and clipping. Each task keeps its own intervals for drill-down.
export function coveredTime(ranges: [number, number][]) {
  ranges.sort(([a], [b]) => a - b)
  let through = -Infinity
  let ms = 0
  for (const [start, end] of ranges) {
    ms += Math.max(0, end - Math.max(start, through))
    through = Math.max(through, end)
  }
  return ms
}

export function totalMinutes(entries: Entry[]) {
  return Math.round(coveredTime(entries.flatMap(spans)) / 60000)
}

// Closed intervals are already durable in the timer. Show them until finish or bedtime
// moves the session into entries, without creating a second editable copy or a survey.
export function scheduleEntries(data: Journal): Entry[] {
  const rows = [...data.entries]
  for (const t of unfinished(data)) {
    const intervals = t.intervals.filter(([a, b]) => b !== null && b > a)
    if (!intervals.length) continue
    const start = new Date(intervals[0][0])
    rows.push({
      id: 'timer:' + t.id,
      date: today(start),
      start: start.getHours() * 60 + start.getMinutes(),
      duration: Math.max(1, Math.round(intervalTime(intervals, 0) / 60000)),
      activity: t.activity,
      links: t.activity.taskId ? { [t.activity.taskId]: 'В работе' } : undefined,
      intervals,
    })
  }
  return rows
}
