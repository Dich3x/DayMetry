import { unfinished } from './intervals'
import { pageTree } from './pageTree'
import { documentSchema } from './documents'
import { appearance, iconName } from '@/shared/lib/appearance'
import { plan, goal } from './plans'
import { task, project, linkLegacyRepeats, workedTaskIds } from './tasks'
import { startWorkedProjects } from './projects'
import { daySchema, timeZoneName } from './day'
import { timeLimits } from './timeLimits'
import { pomodoro, stepCursor } from './pomodoro'
import { observation, template } from './survey'
import { z } from 'zod'
export const activity = timeLimits.safeExtend({
  id: z.string().min(1).optional(),
  hidden: z.boolean().optional(),
  pomodoro: pomodoro.optional(),
  taskId: z.string().optional(),
  importance: task.shape.importance.optional(),
  title: z.string().min(1),
  subject: z.string(),
  group: z.string(),
  rest: z.boolean().optional(),
  groupName: z.string().optional(),
  color: z.string().optional(),
  template: z.string().optional(),
  extraTemplates: z.array(z.string()).optional(),
  icon: iconName,
  extraGroups: z.array(z.object({ id: z.string(), name: z.string() })).optional(),
  groupColor: z.string().optional(),
})
const intervals = z.array(z.tuple([z.number(), z.number().nullable()]))
const timer = z
  .object({
    id: z.string().min(1).optional(),
    activity,
    standalone: z.literal(true).optional(),
    intervals,
    // At bedtime only the clock and the reference for a later survey carry over.
    carry: z
      .object({
        startedAt: z.number(),
        elapsedMs: z.number().nonnegative(),
        entryId: z.string().optional(),
      })
      .optional(),
    notified: z.boolean(),
    step: stepCursor.optional(),
  })
  .refine(
    ({ step, activity: a }) =>
      !step || (a.pomodoro && step.index < a.pomodoro.steps.length * a.pomodoro.repeats),
  )
  .refine((t) => t.intervals.length > 0 || !!(t.id && t.carry))
  // Timers created before switching was supported have no ID. Reads must agree across tabs.
  .transform((t) => ({ ...t, id: t.id ?? 'legacy-' + t.intervals[0][0] }))
const surveyRef = z.object({ id: z.string(), version: z.string() })
const association = z.object({
  id: z.string(),
  title: z.string(),
  project: z.string(),
  projectName: z.string(),
})
export const entry = z.object({
  associations: z.array(association).optional(),
  links: z.record(z.string(), z.string()).optional(),
  intervals: intervals.min(1).optional(),
  note: z.string().optional(),
  id: z.string(),
  activity,
  start: z.number().min(0),
  duration: z.number().positive(),
  date: z.string().optional(),
})
export type Entry = z.infer<typeof entry>
export type Activity = z.infer<typeof activity>
const scheduleTime = z.union([z.literal(''), z.iso.time({ precision: -1 })]).default('')
export const progressFields = {
  taskProgress: z.array(
    z.object({
      id: z.string(),
      status: task.shape.status,
      created: z.int().nonnegative().optional(),
      slot: z.int().nonnegative().optional(),
      from: z.iso.date().optional(),
    }),
  ),
  projectProgress: z.array(z.object({ id: z.string(), state: project.shape.state })),
  planProgress: z.array(
    z.object({ id: z.string(), done: z.array(z.string()), skip: z.array(z.string()) }),
  ),
}
const journal = z.object({
  detached: z.object(progressFields).optional(),
  theme: z.enum(['system', 'dark', 'light']).optional(),
  defaultPrivate: z.boolean().optional(),
  available: z.number().default(0),
  weights: z.array(z.number()).length(10).default(Array(10).fill(1)),
  plans: z.array(plan).default([]),
  goals: z.array(goal).default([]),
  tasks: z.array(task).default([]),
  projects: z.array(project).default([]),
  projectPages: z.array(documentSchema).default([]),
  timer: timer.refine((t) => t.intervals.length > 0).optional(),
  activityTimer: timer
    .refine((t) => t.standalone && !t.activity.taskId && t.intervals.length > 0)
    .optional(),
  pausedTimers: z
    .array(timer.refine((t) => t.intervals.every(([, end]) => end !== null)))
    .default([]),
  pending: surveyRef
    .extend({ next: activity.optional(), queue: z.array(surveyRef).optional() })
    .optional(),
  catalog: z.array(activity).default([]),
  customGroups: z
    .record(
      z.string(),
      z.object({
        ...appearance,
        hidden: z.boolean().optional(),
        name: z.string(),
        color: z.string(),
      }),
    )
    .default({}),
  days: z.array(daySchema).default([]),
  timeZone: z.union([z.literal(''), timeZoneName]).default(''),
  morning: scheduleTime,
  evening: scheduleTime,
  autoEnd: scheduleTime,
  templates: z.array(template).default([]),
  observations: z.array(observation).default([]),
  entries: z.array(entry),
  signals: z
    .object({
      energy: z.string().optional(),
      motivation: z.string().optional(),
      focus: z.string().optional(),
    })
    .default({}),
})
export type Journal = z.infer<typeof journal>

// Older versions left the task in the backlog even after starting its timer.
export const schema = journal.transform((data) => {
  // Legacy catalog rows have no ID. A deterministic migration keeps old tabs in agreement.
  const catalog = new Map(data.catalog.map((a) => [a.title, (a.id ??= 'legacy:' + a.title)]))
  // Forms and the existing server still accept activity names. Persist the resolved key for lookups.
  for (const row of [...data.projects, ...data.tasks, ...data.plans, ...data.goals]) {
    const title =
      'activity' in row
        ? row.activity
        : 'target' in row
          ? row.target
          : row.task || row.habit
            ? ''
            : row.name
    const id = catalog.get(title)
    if (id) row.activityId = id
    else delete row.activityId
  }
  linkLegacyRepeats(data.tasks)
  const tasks = new Map(data.tasks.map((t) => [t.id, t]))
  const projects = new Map(data.projects.map((p) => [p.id, p.name]))
  for (const row of unfinished(data)) {
    const a = row.activity
    if (!a.id && !a.taskId && catalog.has(a.title)) a.id = catalog.get(a.title)
  }
  for (const e of data.entries) {
    const ids = new Set([e.activity.taskId, ...Object.keys(e.links ?? {})])
    const links = e.associations?.filter((x) => ids.has(x.id)) ?? []
    for (const id of ids) {
      const t = id && tasks.get(id)
      if (t && !links.some((x) => x.id === id))
        links.push({
          id: t.id,
          title: t.title,
          project: t.project,
          projectName: projects.get(t.project) ?? '',
        })
    }
    if (links.length) e.associations = links
    else delete e.associations
  }
  const planned = data.tasks.filter((t) => t.status === 'В планах')
  if (planned.length) {
    const started = workedTaskIds(data)
    for (const t of planned) if (started.has(t.id)) t.status = 'В работе'
  }
  startWorkedProjects(data)
  return data
})

export function validate(raw: unknown) {
  const data = schema.parse(raw)
  for (const ids of [
    data.projects.map((p) => p.id),
    data.tasks.map((t) => t.id),
    data.catalog.map((a) => a.id!),
    data.plans.map((p) => p.id),
    data.goals.map((g) => g.id),
    data.entries.map((e) => e.id),
    data.observations.map((o) => o.id),
    data.templates.map((t) => t.version),
  ]) {
    if (ids.some((id) => !id) || new Set(ids).size !== ids.length)
      throw Error('Пустой или повторяющийся идентификатор.')
  }
  const projects = new Set(data.projects.map((p) => p.id))
  if (data.projectPages.some((p) => !projects.has(p.projectId)))
    throw Error('Для страницы не найден проект.')
  pageTree(data.projectPages)
  const blockIds = data.projectPages.flatMap((p) => p.blocks.map((b) => b.id))
  if (new Set(blockIds).size !== blockIds.length)
    throw Error('Повторяющийся идентификатор страницы или блока.')
  const timerIds = unfinished(data).map((t) => t.id)
  if (new Set(timerIds).size !== timerIds.length) throw Error('Повторяющийся таймер.')
  if (data.pending) {
    for (const ref of [data.pending, ...(data.pending.queue ?? [])]) {
      if (
        !data.entries.some((e) => e.id === ref.id) ||
        !data.templates.some((t) => t.version === ref.version)
      )
        throw Error('Неверные связи')
    }
  }
  return data
}
