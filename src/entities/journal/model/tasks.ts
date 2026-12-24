import { z } from 'zod'
import { type Journal, type Activity } from './schema'
export const project = z.object({
  id: z.string(),
  name: z.string().min(1),
  goal: z.string(),
  activity: z.string(),
  state: z.enum(['Активен', 'Пауза', 'Завершён']),
  from: z.string(),
  until: z.string(),
})
export const task = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string().min(1),
  project: z.string(),
  activity: z.string(),
  parent: z.string(),
  status: z.enum(['В планах', 'В работе', 'Готово']),
  importance: z.enum(['P0', 'P1', 'P2']),
  rank: z.number(),
  due: z.string(),
  horizon: z.string(),
  mode: z.string(),
  area: z.string(),
  kind: z.string(),
  assignee: z.string(),
  minutes: z.number().positive(),
  energy: z.number(),
  focus: z.number(),
  dependencies: z.array(z.string()),
})
export type Task = z.infer<typeof task>
export type Project = z.infer<typeof project>
export function blocked(d: Journal, t: Task) {
  return (
    t.status === 'Готово' ||
    (!!t.project && d.projects.find((p) => p.id === t.project)?.state !== 'Активен') ||
    t.dependencies.some((id) => d.tasks.find((x) => x.id === id)?.status !== 'Готово')
  )
}
export function activityFor(d: Journal, t: Task): Activity {
  const project = d.projects.find((p) => p.id === t.project)
  const a = d.catalog.find((a) => a.title === (t.activity || project?.activity)) ?? d.catalog[0]
  return { ...a, title: t.title, subject: project?.name || a.title, minutes: t.minutes, taskId: t.id }
}
export function circular(tasks: Task[], target: Task) {
  const lookup = new Map(tasks.map((t) => [t.id, t]))
  const seen = new Set<string>()
  function check(id: string): boolean {
    if (id === target.id) return true
    const t = lookup.get(id)
    if (!t || seen.has(id)) return false
    seen.add(id)
    return [t.parent, ...t.dependencies].some(check)
  }
  return [target.parent, ...target.dependencies].some(check)
}
