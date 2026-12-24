import { documentSchema } from './documents'
import { appearance, iconName } from '@/shared/lib/appearance'
import { plan, goal } from './plans'
import { task, project } from './tasks'
import { daySchema } from './day'
import { defaults, observation, template } from './survey'
import { z } from 'zod'
import { activities } from './activities'
export const activity = z.object({
  taskId: z.string().optional(),
  importance: task.shape.importance.optional(),
  title: z.string().min(1),
  subject: z.string(),
  group: z.string().min(1),
  groupName: z.string().optional(),
  color: z.string().optional(),
  template: z.string().optional(),
  minutes: z.number().positive(),
  icon: iconName,
  extraGroups: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
  groupColor: z.string().optional(),
})
const intervals = z.array(z.tuple([z.number(), z.number().nullable()])).min(1)
export const entry = z.object({
  links: z.record(z.string(), z.string()).optional(),
  intervals: intervals.optional(),
  note: z.string().optional(),
  id: z.string(),
  activity,
  start: z.number().min(0),
  duration: z.number().positive(),
  date: z.string().optional(),
})
export type Entry = z.infer<typeof entry>
export type Activity = z.infer<typeof activity>
export const schema = z.object({
  available: z.number().default(0),
  weights: z.array(z.number()).length(10).default(Array(10).fill(1)),
  plans: z.array(plan).default([]),
  goals: z.array(goal).default([]),
  tasks: z.array(task).default([]),
  projects: z.array(project).default([]),
  projectPages: z.array(documentSchema).default([]),
  timer: z.object({ activity, intervals, notified: z.boolean() }).optional(),
  pending: z.object({ id: z.string(), version: z.string(), next: activity.optional() }).optional(),
  catalog: z.array(activity).default(activities),
  customGroups: z
    .record(z.string(), z.object({ ...appearance, name: z.string(), color: z.string() }))
    .default({}),
  days: z.array(daySchema).default([]),
  morning: z.string().default(''),
  evening: z.string().default(''),
  templates: z.array(template).min(1).default(defaults),
  observations: z.array(observation).default([]),
  entries: z.array(entry),
  values: z.array(z.number().min(0).max(10).nullable()).length(5),
})
export type Journal = z.infer<typeof schema>
export function validate(raw: unknown) {
  const data = schema.parse(raw)
  const projects = new Set(data.projects.map((p) => p.id))
  if (data.projectPages.some((p) => !projects.has(p.projectId)))
    throw Error('Для страницы не найден проект.')
  const pageIds = new Set(data.projectPages.map((p) => p.id))
  const blockIds = data.projectPages.flatMap((p) => p.blocks.map((b) => b.id))
  if (pageIds.size !== data.projectPages.length || new Set(blockIds).size !== blockIds.length)
    throw Error('Повторяющийся идентификатор страницы или блока.')
  for (const t of defaults)
    if (!data.templates.some((x) => x.id === t.id)) throw Error('Отсутствует шаблон')
  if (
    !data.catalog.length ||
    (data.pending &&
      (!data.entries.some((e) => e.id === data.pending?.id) ||
        !data.templates.some((t) => t.version === data.pending?.version)))
  )
    throw Error('Неверные связи')
  return data
}
