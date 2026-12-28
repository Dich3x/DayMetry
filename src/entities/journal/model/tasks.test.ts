import { schema, validate } from './schema'
import { testTask } from './testTask'
import { testDay } from './testDay'
import { begin, finish, closeDayTimers } from './timer'
import { test, expect } from 'vitest'
import {
  activityFor,
  taskActivity,
  parentConflict,
  timerTasks,
  task,
  nextPriority,
  taskError,
  type Task,
} from './tasks'
test('режимы старых задач читаются из копии', () => {
  expect(task.shape.mode.parse('Делегировать ИИ')).toBe('AI')
  expect(task.shape.mode.parse('Совместно')).toBe('S')
  expect(task.shape.mode.parse('Самостоятельно')).toBe('S')
  expect(task.shape.mode.safeParse('неизвестно').success).toBe(false)
})
test('номер занят только внутри проекта', () => {
  const t = { id: 'a', project: '1', rank: 4, dependencies: [] } as unknown as Task
  expect(nextPriority([t], '1')).toBe(5)
  expect(nextPriority([t], '2')).toBe(1)
  expect(taskError([t], { ...t, id: 'b' })).toContain('занят')
  expect(taskError([t], { ...t, id: 'b', project: '2' })).toBeUndefined()
})

function family() {
  return schema.parse({
    entries: [],
    days: [testDay],
    catalog: [
      { title: 'Учёба', subject: '', group: 'work', icon: 'BookOpen', template: 'q', minutes: 30 },
      { title: 'Отдых', subject: '', group: 'home', icon: 'Sun', minutes: null },
    ],
    projects: [
      { id: 'p', name: 'Язык', activity: 'Учёба', state: 'Активен', goal: '', from: '', until: '' },
      { id: 'h', name: 'Дом', activity: 'Отдых', state: 'Активен', goal: '', from: '', until: '' },
    ],
    tasks: [
      { ...testTask('top'), project: 'p' },
      { ...testTask('middle'), parent: 'top' },
      { ...testTask('leaf'), parent: 'middle' },
    ],
  })
}

test('подзадача наследует занятие, группу и опрос через родителей, сохраняя свой проект и лимиты', () => {
  const data = family()
  const options = timerTasks(data)
  expect([...options.keys()]).toEqual(['leaf'])
  const leaf = options.get('leaf')!
  expect(leaf.pathProject?.name).toBe('Язык')
  expect(leaf.pathActivity?.title).toBe('Учёба')
  expect(leaf.parents.map((t) => t.id)).toEqual(['top', 'middle'])
  begin(data, { ...data.catalog[0], taskId: 'leaf' }, 0)
  expect(data.timer?.activity).toMatchObject({
    title: 'leaf',
    id: data.catalog[0].id,
    subject: 'Учёба',
    group: 'work',
    template: 'q',
    minutes: null,
    taskId: 'leaf',
  })
  finish(data, 60000)
  const entry = validate(data).entries[0]
  expect(entry.activity).toMatchObject({ group: 'work', template: 'q' })
  expect(entry.associations).toEqual([{ id: 'leaf', title: 'leaf', project: '', projectName: '' }])
  expect(entry.links).toEqual({ leaf: 'В работе' })
  expect(data.tasks.every((t) => !t.activity && !t.activityId)).toBe(true)
})

test('явное занятие важнее ближайшего родителя, а проект подзадачи применяется только без родителя', () => {
  const data = family()
  const [top, middle, leaf] = data.tasks
  leaf.project = 'h'
  expect(activityFor(data, leaf)).toMatchObject({ subject: 'Дом', group: 'work', template: 'q' })
  middle.activity = 'Отдых'
  expect(timerTasks(data).get('leaf')?.pathActivity?.title).toBe('Учёба')
  expect(timerTasks(data).get('leaf')?.item.group).toBe('home')
  expect(activityFor(data, leaf).template).toBeUndefined()
  leaf.activity = 'Учёба'
  expect(timerTasks(data).get('leaf')?.item.group).toBe('work')
  leaf.activity = ''
  middle.activity = ''
  top.project = ''
  expect(taskActivity(data, leaf)).toBeUndefined()
  leaf.parent = ''
  expect(taskActivity(data, leaf)?.title).toBe('Отдых')
})

test('смена занятия проекта применяется к новому запуску и сохраняет старые записи и таймеры', () => {
  const data = family()
  const leaf = data.tasks[2]
  const item = activityFor(data, leaf)
  begin(data, item, 0)
  finish(data, 60000)
  const before = validate(data).entries
  begin(data, item, 120000)
  data.projects[0].activity = 'Отдых'
  const updated = validate(data)
  expect(updated.entries).toEqual(before)
  expect(updated.timer?.activity).toEqual(data.timer?.activity)
  finish(updated, 180000)
  expect(updated.entries[1].activity.group).toBe('work')
  begin(updated, item, 240000)
  expect(updated.timer?.activity.group).toBe('home')
  expect(updated.entries[0]).toEqual(before[0])
})

test('зацикленная цепочка из старой копии не приводит к бесконечному поиску занятия', () => {
  const data = family()
  data.tasks[0].parent = 'middle'
  expect(taskActivity(data, data.tasks[2])).toBeUndefined()
  expect(timerTasks(data).size).toBe(0)
})

test('перенос, включение помодоро и новая подзадача проверяются на момент сохранения', () => {
  const d = schema.parse({ entries: [], days: [testDay], tasks: [testTask('t'), testTask('c')] })
  const [parent, child] = d.tasks
  const sub = { ...child, parent: 't' }
  const pomodoro = { repeats: 1, steps: [{ title: 'Шаг', minutes: 10 }] }
  expect(parentConflict(d, [{ ...parent, pomodoro }, sub])).toContain('помодоро')
  begin(d, activityFor(d, parent), 0)
  expect(parentConflict(d, [parent, sub])).toContain('уже запущена')
  closeDayTimers(d, 60000)
  expect(parentConflict(d, [parent, sub])).toContain('уже запущена')
  finish(d, 90000, d.pausedTimers[0].id)
  expect(parentConflict(d, [parent, sub])).toBeUndefined()
  d.tasks = [parent, sub]
  expect(parentConflict(d, [{ ...parent, pomodoro }, sub])).toContain('помодоро')
})
