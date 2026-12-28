import { visibility } from './visibility'
import { today } from './day'
import { nextDay, repeatDateLabel, repeatDates } from './recurrence'
import type { Journal } from './schema'
import { parentRestriction, newTaskInstance, nextPriority, type Task } from './tasks'

// Completing the source never ends the series. A repeat belongs to the same parent and projects.
export function repeatBlock(data: Journal, source: Task, graph = visibility(data)): string | undefined {
  if (graph.get('task', source.id)?.reason) return 'Повторы скрытой задачи приостановлены.'
  const seen = new Set<string>()
  let node: Task | undefined = source
  while (node) {
    if (seen.has(node.id)) return 'Проверьте связи родительских задач.'
    seen.add(node.id)
    if (node !== source && node.status === 'Готово')
      return 'Родительская задача «' + node.title + '» завершена.'
    if (node.id === source.parent) {
      const reason = parentRestriction(data, node)
      if (reason) return 'Родительская задача «' + node.title + '» — ' + reason + '.'
    }
    if (node.project) {
      const id: string = node.project
      const project = data.projects.find((p) => p.id === id)
      if (!project) return 'Проект не найден.'
      if (project.state === 'Завершён') return 'Проект «' + project.name + '» завершён.'
      if (project.state === 'Пауза') return 'Проект «' + project.name + '» на паузе.'
    }
    if (!node.parent) return
    const parent: string = node.parent
    node = data.tasks.find((t) => t.id === parent)
    if (!node) return 'Родительская задача не найдена.'
  }
}

function addRepeats(data: Journal, task: Task, dates: Iterable<string>, names: Set<string>) {
  const rule = task.repeat!
  let rank = task.project ? nextPriority(data.tasks, task.project) : 1
  for (const date of dates) {
    const item = newTaskInstance(task, task.project ? rank++ : 1)
    const suffix = rule.mode === 'auto' ? repeatDateLabel(date) : 'повтор ' + (rule.created + 1)
    const base = task.title + ' · ' + suffix
    item.title = base
    for (let n = 2; names.has(item.title); n++) item.title = base + ' (' + n + ')'
    names.add(item.title)
    if (task.due) item.due = date
    data.tasks.push(item)
    rule.created++
    if (rule.mode === 'auto') {
      rule.start ??= rule.from
      rule.from = nextDay(date)
    }
  }
}

export function createManualRepeat(data: Journal, source: Task, now: number) {
  const task = data.tasks.find((t) => t.id === source.id)
  if (task?.repeat?.mode !== 'manual' || task.repeat.created !== source.repeat?.created)
    return 'Задача изменилась. Проверьте список повторов.'
  const blocked = repeatBlock(data, task)
  if (blocked) return blocked
  addRepeats(data, task, [today(new Date(now), data.timeZone)], new Set(data.tasks.map((t) => t.title)))
}

export function repeatsDue(data: Journal, date: string) {
  const graph = visibility(data)
  return data.tasks.some(
    (task) =>
      task.repeat?.mode === 'auto' &&
      repeatDates(task.repeat, date).next().value &&
      !repeatBlock(data, task, graph),
  )
}

// Inside the IndexedDB transaction, re-read each cursor. Another tab may already have advanced it.
export function createDueRepeats(data: Journal, now: number) {
  const date = today(new Date(now), data.timeZone)
  const graph = visibility(data)
  const names = new Set(data.tasks.map((t) => t.title))
  for (const task of data.tasks) {
    const rule = task.repeat
    if (
      rule?.mode !== 'auto' ||
      rule.created >= rule.limit ||
      rule.from > date ||
      repeatBlock(data, task, graph)
    )
      continue
    addRepeats(data, task, repeatDates(rule, date), names)
  }
}
