import { z } from 'zod'
import { schema, validate, progressFields, type Journal } from './schema'
import { selectedTimers } from './intervals'
import { today } from './day'
import { advanceRepeat, nextDay } from './recurrence'

export const branches = ['journal', 'configuration'] as const
export type Branch = (typeof branches)[number]
export const branchNames = { journal: 'Ведение журнала', configuration: 'Структура и настройки' }

export const logSchema = z.object({
  ...progressFields,
  days: schema.in.shape.days,
  entries: schema.in.shape.entries,
  observations: schema.in.shape.observations,
  timer: schema.in.shape.timer,
  activityTimer: schema.in.shape.activityTimer,
  pausedTimers: schema.in.shape.pausedTimers,
  pending: schema.in.shape.pending,
  forms: schema.in.shape.templates,
})
export type LogData = z.infer<typeof logSchema>

// Keep results with the journal, including those whose definitions are temporarily absent.
export function journalPart(d: Journal): LogData {
  const { days, entries, observations, timer, activityTimer, pausedTimers, pending } = d
  const versions = new Set([
    ...observations.map((o) => o.version),
    pending?.version,
    ...(pending?.queue ?? []).map((q) => q.version),
  ])
  return {
    days,
    entries,
    observations,
    timer,
    activityTimer,
    pausedTimers,
    pending,
    forms: d.templates.filter((t) => versions.has(t.version)),
    taskProgress: [
      ...(d.detached?.taskProgress ?? []),
      ...d.tasks
        .filter(
          (t) =>
            t.status !== 'В планах' ||
            t.repeat?.created ||
            (t.repeat?.mode === 'auto' && t.repeat.start),
        )
        .map((t) => ({
          id: t.id,
          status: t.status,
          created: t.repeat?.created,
          slot: t.repeat?.mode === 'auto' ? t.repeat.slot : undefined,
          from: t.repeat?.mode === 'auto' ? t.repeat.from : undefined,
        })),
    ],
    projectProgress: [
      ...(d.detached?.projectProgress ?? []),
      ...d.projects.filter((p) => p.state !== 'Не начат').map(({ id, state }) => ({ id, state })),
    ],
    planProgress: [
      ...(d.detached?.planProgress ?? []),
      ...d.plans
        .filter((p) => p.done.length || p.skip.length)
        .map(({ id, done, skip }) => ({ id, done, skip })),
    ],
  }
}

export function configuration(d: Journal): Journal {
  // Only explicitly transferable fields belong in a configuration, including public exports.
  const {
    theme,
    defaultPrivate,
    available,
    weights,
    plans,
    goals,
    tasks,
    projects,
    projectPages,
    catalog,
    customGroups,
    timeZone,
    morning,
    evening,
    autoEnd,
    templates,
    signals,
  } = d
  const c: Journal = structuredClone({
    theme,
    defaultPrivate,
    available,
    weights,
    plans,
    goals,
    tasks,
    projects,
    projectPages,
    catalog,
    customGroups,
    timeZone,
    morning,
    evening,
    autoEnd,
    templates,
    signals,
    days: [],
    entries: [],
    observations: [],
    pausedTimers: [],
  })
  for (const t of c.tasks) {
    t.status = 'В планах'
    if (t.repeat) {
      t.repeat.created = 0
      if (t.repeat.mode === 'auto') {
        t.repeat.from = t.repeat.start ?? t.repeat.from
        delete t.repeat.start
        delete t.repeat.slot
      }
    }
  }
  for (const p of c.projects) p.state = 'Не начат'
  for (const p of c.plans) {
    p.done = []
    p.skip = []
  }
  return c
}

export function joinBranches(config: Journal, log: LogData) {
  const d = configuration(config)
  const { days, entries, observations, timer, activityTimer, pausedTimers, pending } = log
  Object.assign(d, { days, entries, observations, timer, activityTimer, pausedTimers, pending })
  const tasks = new Map(log.taskProgress.map((t) => [t.id, t]))
  const projects = new Map(log.projectProgress.map((p) => [p.id, p]))
  const plans = new Map(log.planProgress.map((p) => [p.id, p]))
  for (const t of d.tasks) {
    const result = tasks.get(t.id)
    if (!result) continue
    t.status = result.status
    if (t.repeat && result.created !== undefined) {
      const r = t.repeat
      r.created =
        r.mode === 'manual' || r.limit === null ? result.created : Math.min(r.limit, result.created)
      if (
        r.mode === 'auto' &&
        result.from &&
        (result.from > r.from || (result.from === r.from && result.slot))
      )
        advanceRepeat(r, result.from, result.slot)
    }
    tasks.delete(t.id)
  }
  for (const p of d.projects) {
    p.state = projects.get(p.id)?.state ?? p.state
    projects.delete(p.id)
  }
  for (const p of d.plans) {
    Object.assign(p, plans.get(p.id))
    plans.delete(p.id)
  }
  if (tasks.size || projects.size || plans.size)
    d.detached = {
      taskProgress: [...tasks.values()],
      projectProgress: [...projects.values()],
      planProgress: [...plans.values()],
    }
  // Historical measurements must still resolve their exact questionnaire after a config rollback.
  const versions = new Set(d.templates.map((t) => t.version))
  d.templates.unshift(
    ...log.forms.filter((t) => !versions.has(t.version)).map((t) => ({ ...t, archived: true })),
  )
  return validate(d)
}

// Never accrue time or generate a backlog while a snapshot was on disk.
export function resumeSnapshot(d: Journal, at: number, pause = true, now = new Date()) {
  if (pause)
    for (const t of selectedTimers(d)) {
      const last = t.intervals.at(-1)
      if (last && last[1] === null) last[1] = Math.max(last[0], at)
    }
  const date = today(now, d.timeZone)
  for (const { repeat: r } of d.tasks)
    if (
      r?.mode === 'auto' &&
      (r.from < date || (r.from === date && r.frequency.kind !== 'intraday'))
    ) {
      advanceRepeat(r, nextDay(date))
    }
  return d
}
