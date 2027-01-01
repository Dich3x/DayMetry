import { privateTasks } from './privacy'
import { completeData, visibleJournal } from './visibility'
import { appearance } from '@/shared/lib/appearance'
import { z } from 'zod'
import { type Journal, type Activity, type Entry } from './schema'
import { coveredTime, spans, unfinished, type Timer } from './intervals'
import { liveActivities } from './activities'
import { timeLimits } from './timeLimits'
import { pomodoro } from './pomodoro'
import { taskRepeat, repeatDateLabel } from './recurrence'
import { local } from './day'
const visibility = {
  activityId: z.string().optional(),
  hidden: z.boolean().optional(),
  private: z.boolean().optional(),
}
export const project = z.object({
  ...visibility,
  ...appearance,
  id: z.string(),
  name: z.string().min(1),
  goal: z.string(),
  activity: z.string(),
  state: z.enum(['Не начат', 'Активен', 'Пауза', 'Завершён']),
  from: z.string(),
  until: z.string(),
})
export const taskRequirement = z.enum(['Обязательная', 'Опциональная'])
export const task = timeLimits
  .safeExtend({
    ...visibility,
    pomodoro: pomodoro.optional(),
    repeat: taskRepeat.optional(),
    repeatOf: z.string().min(1).optional(),
    habit: z.boolean().optional(),
    startsOn: z.iso.date().optional(),
    slotTime: z.iso.time({ precision: -1 }).optional(),
    startFrom: z.iso.time({ precision: -1 }).optional(),
    startUntil: z.iso.time({ precision: -1 }).optional(),
    ...appearance,
    id: z.string(),
    code: z.string(),
    title: z.string().min(1),
    project: z.string(),
    activity: z.string(),
    parent: z.string(),
    status: z.enum(['В планах', 'В работе', 'Готово']),
    requirement: taskRequirement.default('Обязательная'),
    importance: z.enum(['P0', 'P1', 'P2']),
    rank: z.number(),
    due: z.string(),
    horizon: z.string(),
    mode: z.preprocess(
      (value) => {
        if (value === 'Делегировать ИИ' || value === 'AI — делегировать') return 'AI'
        if (
          value === 'Самостоятельно' ||
          value === 'Совместно' ||
          value === 'S — самостоятельно' ||
          value === 'C — совместно'
        )
          return 'S'
        return value
      },
      z.enum(['S', 'AI']),
    ),
    area: z.string(),
    kind: z.string(),
    assignee: z.string(),
    energy: z.number(),
    focus: z.number(),
    dependencies: z.array(z.string()),
  })
  .refine((t) => !t.startFrom || !t.startUntil || t.startFrom <= t.startUntil)
export type Task = z.infer<typeof task>
export type Project = z.infer<typeof project>

// Earlier auto repeats had only the generated date suffix. Recover an unambiguous series
// within its recorded cursor, without removing tasks or inferring links from titles alone.
export function linkLegacyRepeats(tasks: Task[]) {
  const sources = new Map<string, Task[]>()
  const linked = new Map<string, number>()
  for (const t of tasks) {
    if (t.repeatOf) linked.set(t.repeatOf, (linked.get(t.repeatOf) ?? 0) + 1)
    if (t.repeat?.mode !== 'auto' || !t.repeat.created || !t.repeat.start) continue
    const list = sources.get(t.title) ?? []
    list.push(t)
    sources.set(t.title, list)
  }
  if (!sources.size) return
  const candidates = new Map<Task, { task: Task; date: string }[]>()
  for (const task of tasks) {
    if (task.repeatOf || task.repeat || task.code || task.startsOn) continue
    const match = /^(.*) · (\d{2})\.(\d{2})\.(\d{4})(?: \(\d+\))?$/.exec(task.title)
    if (!match) continue
    const [, title, day, month, year] = match
    const date = year + '-' + month + '-' + day
    if (!z.iso.date().safeParse(date).success) continue
    const matches = sources
      .get(title)
      ?.filter(
        (t) =>
          t.repeat?.mode === 'auto' &&
          t.repeat.start! <= date &&
          date < t.repeat.from &&
          t.project === task.project &&
          t.parent === task.parent &&
          t.activity === task.activity &&
          (t.due ? date : '') === task.due &&
          t.mode === task.mode &&
          t.requirement === task.requirement &&
          t.minutes === task.minutes &&
          t.minMinutes === task.minMinutes &&
          !!t.private === !!task.private,
      )
    if (matches?.length !== 1) continue
    const list = candidates.get(matches[0]) ?? []
    list.push({ task, date })
    candidates.set(matches[0], list)
  }
  for (const [source, rows] of candidates) {
    if (rows.length + (linked.get(source.id) ?? 0) > source.repeat!.created) continue
    for (const { task, date } of rows) {
      task.repeatOf = source.id
      task.startsOn = date
    }
  }
}

// Keep the stored values compatible with older journals and task sync.
export const taskStatusLabels: Record<Task['status'], string> = {
  'В планах': 'Не начата',
  'В работе': 'В работе',
  Готово: 'Завершена',
}

function entryTaskIds({ activity, links }: Entry) {
  const ids = new Set<string>()
  if (activity.taskId) ids.add(activity.taskId)
  if (links) {
    for (const [id, status] of Object.entries(links)) {
      if (status === 'В работе' || status === 'Готово') ids.add(id)
    }
  }
  return ids
}

export function workedTaskIds(data: Journal) {
  const ids = new Set<string>()
  if (data.timer?.activity.taskId) ids.add(data.timer.activity.taskId)
  for (const { activity } of data.pausedTimers) if (activity.taskId) ids.add(activity.taskId)
  for (const entry of data.entries) for (const id of entryTaskIds(entry)) ids.add(id)
  return ids
}

export function recordedTaskTimes(entries: Entry[], timers: Timer[] = [], now = Date.now()) {
  const totals = new Map<string, number>()
  const ranges = new Map<string, [number, number][]>()
  function add(id: string, intervals: [number, number][]) {
    const list = ranges.get(id) ?? []
    for (const interval of intervals) list.push(interval)
    ranges.set(id, list)
  }
  for (const entry of entries) {
    const ids = entryTaskIds(entry)
    if (!ids.size) continue
    // Old undated rows cannot be placed on a common time axis.
    if (!entry.date && !entry.intervals) {
      for (const id of ids) totals.set(id, (totals.get(id) ?? 0) + entry.duration * 60000)
      continue
    }
    const intervals = spans(entry)
    for (const id of ids) add(id, intervals)
  }
  // Previous days in carry already have journal entries.
  for (const t of timers) {
    if (t.activity.taskId)
      add(
        t.activity.taskId,
        t.intervals.map(([a, b]) => [a, b ?? now]),
      )
  }
  for (const [id, intervals] of ranges)
    totals.set(id, (totals.get(id) ?? 0) + coveredTime(intervals))
  return totals
}

// Keep the sequence usable when a child is renamed, moved or deleted.
export function updateSubtaskSteps(tasks: Task[], id: string, child?: Task) {
  for (const parent of tasks) {
    for (const step of parent.pomodoro?.steps ?? []) {
      if (step.subtaskId !== id) continue
      if (child?.parent === parent.id) step.title = child.title
      else delete step.subtaskId
    }
  }
}

export function removeTask(data: Journal, id: string) {
  updateSubtaskSteps(data.tasks, id)
  const secret = privateTasks(data).has(id)
  data.tasks = data.tasks.filter((t) => t.id !== id)
  for (const task of data.tasks) {
    if (task.repeatOf === id) {
      delete task.repeatOf
      delete task.habit
    }
    if (task.parent === id) {
      if (secret) task.private = true
      task.parent = ''
    }
    task.dependencies = task.dependencies.filter((key) => key !== id)
  }
  data.plans = data.plans.filter((p) => p.task !== id)
  for (const o of data.observations) if (o.taskId === id) delete o.taskId
  for (const entry of data.entries) {
    if (entry.links) delete entry.links[id]
    if (entry.activity.taskId === id) delete entry.activity.taskId
  }
  for (const a of liveActivities(data)) if (a.taskId === id) delete a.taskId
}

export function parentRestriction(d: Journal, parent: Task) {
  if (unfinished(d).some((t) => t.activity.taskId === parent.id)) return 'уже запущена'
  if (parent.pomodoro) return 'включено помодоро'
}

// Legacy parent/child links remain editable, but no new conflicting link may be added.
export function parentConflict(d: Journal, next: Task[]) {
  const before = new Map(d.tasks.map((t) => [t.id, t]))
  const after = new Map(next.map((t) => [t.id, t]))
  for (const child of next) {
    if (!child.parent) continue
    const parent = after.get(child.parent)
    if (before.get(child.id)?.parent === child.parent) {
      if (parent?.pomodoro && !before.get(parent.id)?.pomodoro)
        return 'Нельзя включить помодоро у задачи с подзадачами.'
      continue
    }
    if (!parent) return 'Основная задача удалена. Выберите другую.'
    const reason = parentRestriction(d, parent)
    if (reason) return 'Нельзя добавить подзадачу к «' + parent.title + '» — ' + reason + '.'
  }
}

export type TimerTask = {
  task: Task
  parents: Task[]
  pathProject?: Project
  pathActivity?: Activity
  item: Activity
}

// Root first, immediate parent last. A malformed cycle in an old import has no root.
function parentChain(id: string, lookup: (id: string) => Task | undefined) {
  const chain: Task[] = []
  const seen = new Set<string>()
  while (id) {
    if (seen.has(id)) return
    seen.add(id)
    const parent = lookup(id)
    if (!parent) break
    chain.push(parent)
    id = parent.parent
  }
  return chain.reverse()
}

export function startRestriction(t: Task, localTime: string) {
  const date = localTime.slice(0, 10)
  const time = localTime.slice(11, 16)
  if (t.startsOn && (date < t.startsOn || (date === t.startsOn && time < (t.slotTime ?? ''))))
    return 'Доступно с ' + repeatDateLabel(t.startsOn) + (t.slotTime ? ' в ' + t.slotTime : '')
  if (t.startFrom && time < t.startFrom) return 'Можно начать с ' + t.startFrom
  if (t.startUntil && time > t.startUntil) return 'Начать можно было до ' + t.startUntil
}

export function startLabel(t: Task) {
  const window =
    t.startFrom && t.startUntil
      ? t.startFrom + '–' + t.startUntil
      : t.startFrom
        ? 'с ' + t.startFrom
        : t.startUntil
          ? 'до ' + t.startUntil
          : ''
  return [t.habit && 'Привычка', t.startsOn && repeatDateLabel(t.startsOn), t.slotTime, window]
    .filter(Boolean)
    .join(' · ')
}

export function startOrder(t: Task, date: string) {
  const from = t.startFrom ?? ''
  const time = t.slotTime && t.slotTime > from ? t.slotTime : from
  return t.startsOn || time || t.startUntil ? (t.startsOn ?? date) + 'T' + (time || '00:00') : '~'
}

// Existing work may continue after the start window closes.
export function timerTasks(data: Journal, now: number | null = Date.now()) {
  const when = now === null ? undefined : local(new Date(now), data.timeZone)
  const all = completeData(data)
  const d = data === all ? visibleJournal(data) : data
  // Hidden, optional and completed children still make their parent a container.
  const parents = new Set(all.tasks.map((t) => t.parent))
  const done = new Set(all.tasks.filter((t) => t.status === 'Готово').map((t) => t.id))
  const tasks = new Map(d.tasks.map((t) => [t.id, t]))
  const projects = new Map(d.projects.map((p) => [p.id, p]))
  const result = new Map<string, TimerTask>()
  for (const t of d.tasks) {
    if (when && startRestriction(t, when)) continue
    if (parents.has(t.id) || done.has(t.id) || t.dependencies.some((id) => !done.has(id))) continue
    const chain = parentChain(t.parent, (id) => tasks.get(id))
    if (!chain) continue
    if (
      [t, ...chain].some((node) => {
        if (!node.project) return false
        const project = projects.get(node.project)
        return !project || project.state === 'Пауза' || project.state === 'Завершён'
      })
    )
      continue
    // Keep siblings together even when one overrides the activity used for its time.
    const root = chain[0] ?? t
    result.set(t.id, {
      task: t,
      parents: chain,
      pathProject: projects.get(root.project),
      pathActivity: taskActivity(d, root),
      item: activityFor(d, t, chain),
    })
  }
  return result
}

// Empty activity means automatic. Only the root can inherit from its project.
export function taskActivity(
  d: Journal,
  t: Pick<Task, 'parent' | 'project' | 'activity' | 'activityId'>,
  parents = parentChain(t.parent, (id) => d.tasks.find((row) => row.id === id)),
) {
  const root = parents?.[0] ?? t
  const source = t.activity
    ? t
    : (parents?.findLast((p) => p.activity) ??
      (!root.parent && root.project ? d.projects.find((p) => p.id === root.project) : undefined))
  if (!source?.activity) return
  return d.catalog.find((a) =>
    source.activityId ? a.id === source.activityId : a.title === source.activity,
  )
}

export function activityFor(d: Journal, t: Task, parents?: Task[]): Activity {
  const project = d.projects.find((p) => p.id === t.project)
  const a = taskActivity(d, t, parents)
  return {
    ...a,
    group: a?.group ?? '',
    icon: t.icon ?? a?.icon ?? 'Check',
    color: t.color ?? a?.color,
    title: t.title,
    subject: project?.name || a?.title || '',
    minutes: t.pomodoro ? null : t.minutes,
    minMinutes: t.pomodoro ? undefined : t.minMinutes,
    pomodoro: t.pomodoro,
    taskId: t.id,
  }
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

export function nextPriority(tasks: Task[], projectId: string) {
  return tasks.reduce((next, t) => (t.project === projectId ? Math.max(next, t.rank + 1) : next), 1)
}

export function newTaskInstance(source: Task, rank: number): Task {
  const copy = structuredClone(source)
  copy.id = crypto.randomUUID()
  copy.status = 'В планах'
  copy.code = ''
  copy.rank = rank
  delete copy.repeat
  delete copy.repeatOf
  delete copy.startsOn
  delete copy.slotTime
  delete copy.habit
  // Only the original owns its subtasks. Keep their step names and time limits.
  for (const step of copy.pomodoro?.steps ?? []) delete step.subtaskId
  return copy
}

export function draftTaskCopy(tasks: Task[], source: Task): Task {
  const copy = newTaskInstance(source, source.project ? nextPriority(tasks, source.project) : 1)
  const titles = new Set(tasks.map((t) => t.title))
  const base = source.title + ' — копия'
  copy.title = base
  for (let n = 2; titles.has(copy.title); n++) copy.title = base + ' ' + n
  return copy
}

export function taskError(tasks: Task[], item: Task) {
  if (circular(tasks, item)) return 'Обнаружена циклическая зависимость.'
  const others = tasks.filter((t) => item.id !== t.id)
  if (item.code && others.some((t) => t.code === item.code)) return 'Этот код задачи уже занят.'
  if (item.project && others.some((t) => t.project === item.project && t.rank === item.rank))
    return (
      'Приоритет занят в этом проекте. Следующий свободный номер — ' +
      nextPriority(tasks, item.project) +
      '.'
    )
}
