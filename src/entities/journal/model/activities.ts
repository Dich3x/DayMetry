import { type Appearance } from '@/shared/lib/appearance'
import { Zap, Flame, Focus, Smile, HeartPulse } from 'lucide-react'

export const groups: Record<string, Appearance & { name: string; color: string }> = {
  study: { name: 'Учёба', color: '#7466f4' },
  work: { name: 'Работа', color: '#4c9df8' },
  rest: { name: 'Отдых', color: '#36b99b' },
  sport: { name: 'Тренировка', color: '#f6ac51' },
}
export type Group = keyof typeof groups

export const activities: Activity[] = [
  { title: 'Линейная алгебра', group: 'study', subject: 'Математика', minutes: 45, icon: 'Sigma' },
  { title: 'Прогулка', group: 'rest', subject: 'На улице', minutes: 20, icon: 'Footprints' },
  { title: 'Разработка интерфейса', group: 'work', subject: 'Веб-проект', minutes: 50, icon: 'CodeXml' },
  { title: 'Утренняя йога', group: 'sport', subject: 'Йога', minutes: 30, icon: 'Dumbbell' },
  { title: 'Английский язык', group: 'study', subject: 'Чтение', minutes: 60, icon: 'BookOpen' },
  { title: 'Перерыв', group: 'rest', subject: 'Кофе', minutes: 15, icon: 'Coffee' },
  { title: 'Музыка', group: 'rest', subject: 'Плейлист', minutes: 25, icon: 'Headphones' },
  { title: 'Утренняя разминка', group: 'sport', subject: 'Зарядка', minutes: 15, icon: 'Sun' },
]
type Activity = import('./schema').Activity
export const picks = activities.slice(0, 3)

export const metrics = [
  { label: 'Энергия', icon: Zap, color: '#ed9b15', values: [4, 5, 4, 6, 6, 8, 7, 8] },
  { label: 'Мотивация', icon: Flame, color: '#f57748', values: [3, 5, 4, 4, 6, 5, 6, 7] },
  { label: 'Концентрация', icon: Focus, color: '#8164ee', values: [4, 4, 6, 5, 7, 6, 8, 9] },
  { label: 'Настроение', icon: Smile, color: '#1ab692', values: [6, 5, 7, 7, 6, 8, 7, 8] },
  { label: 'Самочувствие', icon: HeartPulse, color: '#ef6389', values: [4, 6, 5, 7, 7, 8, 6, 7] },
]
type Entry = import('./schema').Entry
export const initialEntries: Entry[] = [
  { id: 'a', activity: activities[2], start: 625, duration: 90 },
  { id: 'b', activity: activities[5], start: 610, duration: 15 },
  { id: 'c', activity: activities[4], start: 540, duration: 60 },
  { id: 'd', activity: activities[1], start: 510, duration: 30 },
  { id: 'e', activity: activities[3], start: 465, duration: 30 },
]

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
  return groups[a.group] ?? { name: a.groupName || a.group, color: a.groupColor || a.color || '#675ddd' }
}
export function memberships(a: Activity) {
  return [{ id: a.group, name: groupOf(a).name }, ...(a.extraGroups ?? [])]
}
export function matchesGroups(a: Activity, selected: string[]) {
  return !selected.length || memberships(a).some((g) => selected.includes(g.id))
}
export function templateOf(a: Activity) {
  return (
    a.template ?? ({ study: 'work', work: 'work', rest: 'rest', sport: 'sport' }[a.group] || 'state')
  )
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
