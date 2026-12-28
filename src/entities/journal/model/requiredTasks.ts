import type { Journal } from './schema'
import type { Project, Task } from './tasks'

type Plan = Pick<Journal, 'projects' | 'tasks'>

// Walk the full hierarchy, even through optional parents or children without a project.
export function requiredWork(tasks: Task[]) {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const parents = new Map<string, Task[]>()
  const projects = new Map<string, Task[]>()
  function add(index: Map<string, Task[]>, id: string, task: Task) {
    const list = index.get(id)
    if (list) list.push(task)
    else index.set(id, [task])
  }
  for (const task of tasks) {
    if (task.requirement === 'Опциональная' || task.status === 'Готово') continue
    const seen = new Set<string>()
    const memberships = new Set<string>()
    let node: Task | undefined = task
    while (node && !seen.has(node.id)) {
      seen.add(node.id)
      if (node !== task) add(parents, node.id, task)
      if (node.project) memberships.add(node.project)
      node = byId.get(node.parent)
    }
    for (const id of memberships) add(projects, id, task)
  }
  return { parents, projects }
}

export function completionReason(open?: Task[]) {
  if (!open?.length) return
  if (open.length === 1) return 'Сначала завершите обязательную задачу «' + open[0].title + '».'
  const names = open
    .slice(0, 2)
    .map((t) => '«' + t.title + '»')
    .join(open.length === 2 ? ' и ' : ', ')
  const more = open.length > 2 ? ' и ещё ' + (open.length - 2) : ''
  return 'Сначала завершите обязательные задачи ' + names + more + '.'
}

export function saveProject(data: Plan, item: Project) {
  const previous = data.projects.find((p) => p.id === item.id)
  if (item.state === 'Завершён' && previous?.state !== 'Завершён') {
    const reason = completionReason(requiredWork(data.tasks).projects.get(item.id))
    if (reason) return reason
  }
  data.projects = [...data.projects.filter((p) => p.id !== item.id), item]
}

// Keep old completed items intact. Reject only new conflicts when moving, editing or reopening work.
export function completionConflict(before: Plan, after: Plan) {
  const open = requiredWork(after.tasks)
  const previous = requiredWork(before.tasks)
  function added(next: Task[], old: Task[] | undefined) {
    const ids = new Set(old?.map((t) => t.id))
    return next.some((t) => !ids.has(t.id))
  }
  for (const t of after.tasks) {
    const pending = open.parents.get(t.id)
    if (t.status !== 'Готово' || !pending) continue
    if (!before.tasks.some((p) => p.id === t.id && p.status === 'Готово'))
      return completionReason(pending)
    if (added(pending, previous.parents.get(t.id)))
      return 'Сначала верните в работу задачу «' + t.title + '».'
  }
  for (const p of after.projects) {
    const pending = open.projects.get(p.id)
    if (p.state !== 'Завершён' || !pending) continue
    if (!before.projects.some((item) => item.id === p.id && item.state === 'Завершён'))
      return completionReason(pending)
    if (added(pending, previous.projects.get(p.id)))
      return 'Сначала верните в работу проект «' + p.name + '».'
  }
}

export function reopenTask(data: Plan, id: string) {
  const task = data.tasks.find((t) => t.id === id)
  if (task?.status !== 'Готово') return
  const next = { ...task, status: 'В планах' as const }
  const reason = completionConflict(data, {
    ...data,
    tasks: data.tasks.map((t) => (t === task ? next : t)),
  })
  if (reason) return reason
  task.status = next.status
}
