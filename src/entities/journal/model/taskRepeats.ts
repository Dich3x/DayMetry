import { visibility } from './visibility'
import { local, today } from './day'
import {
  advanceRepeat,
  exhausted,
  nextDay,
  nextOccurrence,
  occurrenceLabel,
  occurrences,
  type Occurrence,
} from './recurrence'
import type { Journal } from './schema'
import { parentRestriction, newTaskInstance, nextPriority, type Task } from './tasks'

// Completing the source never ends the series. A repeat belongs to the same parent and projects.
export function repeatBlock(
  data: Journal,
  source: Task,
  graph = visibility(data),
): string | undefined {
  if (graph.get('task', source.id)?.reason) return 'Повторы скрытой задачи приостановлены.'
  const seen = new Set<string>()
  let node: Task | undefined = source
  while (node) {
    if (seen.has(node.id)) return 'Проверьте связи основных задач.'
    seen.add(node.id)
    if (node !== source && node.status === 'Готово')
      return 'Основная задача «' + node.title + '» завершена.'
    if (node.id === source.parent) {
      const reason = parentRestriction(data, node)
      if (reason) return 'Основная задача «' + node.title + '» — ' + reason + '.'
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
    if (!node) return 'Основная задача не найдена.'
  }
}

function addRepeat(data: Journal, task: Task, occurrence: Occurrence, names: Set<string>) {
  const rule = task.repeat!
  const item = newTaskInstance(task, task.project ? nextPriority(data.tasks, task.project) : 1)
  const suffix = rule.mode === 'auto' ? occurrenceLabel(occurrence) : 'повтор ' + (rule.created + 1)
  const base = task.title + ' · ' + suffix
  item.title = base
  for (let n = 2; names.has(item.title); n++) item.title = base + ' (' + n + ')'
  names.add(item.title)
  if (task.due) item.due = occurrence.date
  if (rule.mode === 'auto') {
    item.repeatOf = task.id
    item.habit = task.habit
    item.startsOn = occurrence.date
    item.slotTime = occurrence.time
    if (occurrence.last) advanceRepeat(rule, nextDay(occurrence.date))
    else advanceRepeat(rule, occurrence.date, occurrence.slot + 1)
  }
  data.tasks.push(item)
  rule.created++
}

export function createManualRepeat(data: Journal, source: Task, now: number) {
  const task = data.tasks.find((t) => t.id === source.id)
  if (task?.repeat?.mode !== 'manual' || task.repeat.created !== source.repeat?.created)
    return 'Задача изменилась. Проверьте список повторов.'
  const blocked = repeatBlock(data, task)
  if (blocked) return blocked
  const date = today(new Date(now), data.timeZone)
  addRepeat(data, task, { date, slot: 0, last: true }, new Set(data.tasks.map((t) => t.title)))
}

// The first habit is the original task. Its scheduled start doesn't spend a repeat.
export function scheduleHabit(task: Task) {
  const rule = task.repeat
  if (!task.habit || rule?.mode !== 'auto' || task.status === 'Готово' || rule.created) return
  const first = occurrences(rule).next().value
  if (!first) return
  task.startsOn = first.date
  task.slotTime = first.time
}

// Skip missed starts while an instance was open. A later slot today is still available.
export function markTaskDone(data: Journal, task: Task, now: number) {
  if (task.status === 'Готово') return
  task.status = 'Готово'
  const source = task.repeatOf ? data.tasks.find((t) => t.id === task.repeatOf) : task
  const rule = source?.repeat
  if (rule?.mode !== 'auto') return
  const when = local(new Date(now), data.timeZone)
  const date = when.slice(0, 10)
  if (rule.from <= date) {
    if (rule.frequency.kind === 'intraday') {
      const slot = rule.frequency.times.findIndex(
        (time, i) => time > when.slice(11) && (rule.from < date || i >= (rule.slot ?? 0)),
      )
      if (slot >= 0) advanceRepeat(rule, date, slot)
      else advanceRepeat(rule, nextDay(date))
    } else if (rule.from < date || !rule.slot) {
      advanceRepeat(rule, nextDay(date))
    }
  }
  createDueRepeats(data, now)
}

function* readyRepeats(data: Journal, date: string) {
  const graph = visibility(data)
  const open = new Set(
    data.tasks.filter((t) => t.status !== 'Готово').map((t) => t.repeatOf ?? t.id),
  )
  for (const task of data.tasks) {
    const rule = task.repeat
    if (
      rule?.mode !== 'auto' ||
      exhausted(rule) ||
      open.has(task.id) ||
      repeatBlock(data, task, graph)
    )
      continue
    const occurrence = nextOccurrence(rule, date, !!task.habit)
    if (occurrence) yield { task, occurrence }
  }
}

export function repeatsDue(data: Journal, date: string) {
  return !readyRepeats(data, date).next().done
}

// Recheck the open instance and cursor together inside the IndexedDB transaction.
export function createDueRepeats(data: Journal, now: number) {
  const names = new Set(data.tasks.map((t) => t.title))
  for (const { task, occurrence } of readyRepeats(data, today(new Date(now), data.timeZone)))
    addRepeat(data, task, occurrence, names)
}
