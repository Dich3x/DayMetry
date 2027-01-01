import { completionConflict } from './requiredTasks'
import type { Entry, Journal } from './schema'
import type { Task } from './tasks'
import { unfinished } from './timer'

// A task can own a session or just be linked to it. Never match by title.
function taskRecords(data: Journal, id: string) {
  const entries: Entry[] = []
  const shared: Entry[] = []
  const otherSessions = new Set(
    data.observations.filter((o) => o.taskId && o.taskId !== id).map((o) => o.session),
  )
  for (const entry of data.entries) {
    const own = entry.activity.taskId === id
    const links = Object.keys(entry.links ?? {})
    if (!own && !links.includes(id)) continue
    if (own && !links.some((key) => key !== id) && !otherSessions.has(entry.id)) entries.push(entry)
    else shared.push(entry)
  }
  const sessions = new Set(entries.map((e) => e.id))
  const observations = data.observations.filter(
    (o) => o.taskId === id || (o.session && sessions.has(o.session)),
  )
  const plans = data.plans.filter((p) => p.task === id && p.done.length)
  return { entries, shared, observations, plans }
}

export function taskHistory(data: Journal, { id, title }: Task) {
  const records = taskRecords(data, id)
  return {
    id,
    title,
    snapshot: JSON.stringify(records),
    entryCount: records.entries.length,
    observationCount: records.observations.length,
    hasShared: records.shared.length > 0,
    hasMarks: records.plans.length > 0,
  }
}

export type TaskHistory = ReturnType<typeof taskHistory>

export function reopenReason(data: Journal, task: Task) {
  const series = task.repeatOf ?? task.id
  if (data.tasks.some(t => t.status !== 'Готово' && (t.repeatOf ?? t.id) === series))
    return 'Сначала завершите открытый повтор этой задачи.'
  if (unfinished(data).some((t) => t.activity.taskId === task.id))
    return 'Сначала остановите таймер этой задачи.'
  const pending = data.pending
  if (pending) {
    const sessions = new Set([pending.id, ...(pending.queue ?? []).map((p) => p.id)])
    if (
      pending.next?.taskId === task.id ||
      data.entries.some(
        (e) => sessions.has(e.id) && (e.activity.taskId === task.id || e.links?.[task.id]),
      )
    )
      return 'Сначала завершите опрос.'
  }
  return completionConflict(data, {
    projects: data.projects,
    tasks: data.tasks.map((t) => (t.id === task.id ? { ...t, status: 'В планах' } : t)),
  })
}

// Recheck both the hierarchy and the exact records shown in the confirmation before deleting anything.
export function reopenTask(data: Journal, expected: TaskHistory) {
  const { id } = expected
  const task = data.tasks.find((t) => t.id === id)
  if (task?.status !== 'Готово') return 'Задача изменилась. Откройте её заново.'
  const reason = reopenReason(data, task)
  if (reason) return reason
  const history = taskRecords(data, id)
  if (task.title !== expected.title || JSON.stringify(history) !== expected.snapshot)
    return 'История задачи изменилась. Закройте окно и проверьте её ещё раз.'

  const entries = new Set(history.entries)
  const observations = new Set(history.observations)
  data.entries = data.entries.filter((e) => !entries.has(e))
  data.observations = data.observations.filter((o) => !observations.has(o))
  for (const e of history.shared) {
    if (e.activity.taskId === id) delete e.activity.taskId
    if (e.links) delete e.links[id]
  }
  for (const plan of history.plans) plan.done = []
  task.status = 'В планах'
}
