import { completionReason, requiredWork } from './requiredTasks'
import type { Journal } from './schema'
import type { Project, Task } from './tasks'

type Plan = Pick<Journal, 'projects' | 'tasks'>
type State = Project['state']

// Keep existing active, paused and completed projects compatible with earlier journals.
export const projectStateLabels: Record<State, string> = {
  'Не начат': 'Не начат',
  Активен: 'В работе',
  Пауза: 'На паузе',
  Завершён: 'Завершён',
}

// Follow the same parent links as requiredWork, including subtasks without their own project.
export function workedProjectIds(tasks: Task[]) {
  const projects = new Set<string>()
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const seen = new Set<string>()
  for (const task of tasks) {
    if (task.status === 'В планах') continue
    let node: Task | undefined = task
    while (node && !seen.has(node.id)) {
      seen.add(node.id)
      if (node.project) projects.add(node.project)
      node = byId.get(node.parent)
    }
  }
  return projects
}

// Work can start a project, but can never finish it or reopen it.
export function startWorkedProjects(data: Plan) {
  const planned = data.projects.filter((p) => p.state === 'Не начат')
  if (!planned.length) return
  const started = workedProjectIds(data.tasks)
  for (const p of planned) if (started.has(p.id)) p.state = 'Активен'
}

export function saveProject(data: Plan, item: Project) {
  const previous = data.projects.find((p) => p.id === item.id)
  if (item.state === 'Завершён' && previous?.state !== 'Завершён') {
    const reason = completionReason(requiredWork(data.tasks).projects.get(item.id))
    if (reason) return reason
  }
  if (item.state === 'Не начат' && workedProjectIds(data.tasks).has(item.id))
    return 'Работа над задачами проекта уже началась.'
  if (previous) Object.assign(previous, item)
  else data.projects.push(item)
}

export function changeProjectState(data: Plan, project: Project, state: State) {
  const current = data.projects.find((p) => p.id === project.id)
  if (!current || current.state !== project.state)
    return 'Статус проекта изменился. Проверьте его ещё раз.'
  return saveProject(data, { ...current, state })
}
