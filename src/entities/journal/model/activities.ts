import type { Activity, Entry, Journal } from './schema'

// Only live activities follow catalog changes. Completed entries keep their snapshots.
export function liveActivities(data: Journal) {
  const rows = [...data.catalog]
  if (data.timer) rows.push(data.timer.activity)
  for (const timer of data.pausedTimers) rows.push(timer.activity)
  if (data.pending?.next) rows.push(data.pending.next)
  return rows
}

export function saveGroup(data: Journal, id: string, group: Journal['customGroups'][string]) {
  data.customGroups[id] = group
  for (const a of liveActivities(data)) {
    if (a.group === id) {
      a.groupName = group.name
      a.groupColor = group.color
    }
    for (const extra of a.extraGroups ?? []) if (extra.id === id) extra.name = group.name
  }
}

export function removeGroup(data: Journal, id: string) {
  if (!id || !data.customGroups[id]) return
  delete data.customGroups[id]
  data.goals = data.goals.filter((g) => g.target !== id)
  for (const a of liveActivities(data)) {
    if (a.extraGroups) a.extraGroups = a.extraGroups.filter((g) => g.id !== id)
    if (a.group !== id) continue
    const next = a.extraGroups?.shift()
    a.group = next?.id ?? ''
    a.groupName = next?.name
    a.groupColor = data.customGroups[a.group]?.color
  }
}

export function removeActivity(data: Journal, title: string) {
  data.catalog = data.catalog.filter((a) => a.title !== title)
  for (const item of [...data.projects, ...data.tasks]) if (item.activity === title) item.activity = ''
  data.goals = data.goals.filter((g) => g.target !== title)
  data.plans = data.plans.filter((p) => p.habit || p.task || p.name !== title)
}

export function duration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return (
    [hours && hours + ' ч', minutes % 60 && (minutes % 60) + ' мин'].filter(Boolean).join(' ') ||
    '0 мин'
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
