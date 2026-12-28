import type { Activity, Journal } from './schema'
import { activityFor, task } from './tasks'

export function testTask(id: string) {
  return task.parse({
    id,
    title: id,
    project: '',
    activity: '',
    parent: '',
    code: '',
    status: 'В планах',
    importance: 'P1',
    rank: 1,
    due: '',
    horizon: '',
    mode: 'S',
    area: '',
    kind: '',
    assignee: '',
    energy: 5,
    focus: 5,
    minutes: null,
    dependencies: [],
  })
}

// Build a real task and its catalog link for tests that exercise the clock.
export function addTimerTask(d: Journal, a: Activity, id = a.taskId ?? a.title) {
  const { taskId, ...source } = a
  if (!d.catalog.some((row) => row.title === a.title))
    d.catalog.push({ ...source, id: 'catalog:' + a.title })
  const item = {
    ...testTask(id),
    title: a.title,
    activity: a.title,
    minutes: a.minutes,
    minMinutes: a.minMinutes,
    pomodoro: a.pomodoro,
  }
  d.tasks.push(item)
  return activityFor(d, item)
}
