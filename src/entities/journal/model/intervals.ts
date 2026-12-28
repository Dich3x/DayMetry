import type { Journal } from './schema'

export type Timer = NonNullable<Journal['timer']>

export function unfinished(data: Journal) {
  return data.timer ? [data.timer, ...data.pausedTimers] : data.pausedTimers
}

export function intervalTime(intervals: Timer['intervals'], now: number) {
  return intervals.reduce((sum, [start, end]) => sum + Math.max(0, (end ?? now) - start), 0)
}
