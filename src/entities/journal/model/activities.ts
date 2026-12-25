import type { Activity, Entry } from './schema'

export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return (
    [hours && hours + ' ч', minutes % 60 && (minutes % 60) + ' мин'].filter(Boolean).join(' ') || '0 мин'
  )
}
export function hhmm(minutes: number) {
  return [Math.floor(minutes / 60) % 24, minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export function minutesOfDay(date: Date) {
  return date.getHours() * 60 + date.getMinutes()
}
export function groupOf(a: Activity) {
  return { name: a.groupName || a.group || 'Без группы', color: a.groupColor || a.color || '#675ddd' }
}
export function memberships(a: Activity) {
  return [{ id: a.group, name: groupOf(a).name }, ...(a.extraGroups ?? [])]
}
export function matchesGroups(a: Activity, selected: string[]) {
  return !selected.length || memberships(a).some((g) => selected.includes(g.id))
}
export function distribution(entries: Entry[]) {
  return Array.from(new Set(entries.map((e) => e.activity.group)))
    .map((key) => ({
      ...groupOf(entries.find((e) => e.activity.group === key)!.activity),
      minutes: entries.reduce((sum, e) => sum + (e.activity.group === key ? e.duration : 0), 0),
    }))
    .filter((item) => item.minutes)
    .sort((a, b) => b.minutes - a.minutes)
}
export function overlaps(entries: Entry[], entry: Entry) {
  return entries.some(
    (other) =>
      other.id !== entry.id &&
      other.start < entry.start + entry.duration &&
      entry.start < other.start + other.duration,
  )
}
