import { testDay } from './testDay'
import { expect, test } from 'vitest'
import { recordObservation, reviseObservation } from './history'
import { savePlan } from './plans'
import { removeGroup, saveGroup, removeActivity } from './activities'
import { schema, validate } from './schema'
import { latest, makeField, measurements, publishTemplate, removeTemplate } from './survey'
import { begin, closeDayTimers, finish, switchTimer, togglePause } from './timer'
import { completeTask, taskSurvey } from './taskCompletion'
import { completionConflict, requiredWork } from './requiredTasks'
import { reopenTask, taskHistory } from './taskHistory'
import { changeProjectState, saveProject } from './projects'
import {
  activityFor,
  removeTask,
  timerTasks,
  draftTaskCopy,
  recordedTaskTimes,
  taskError,
} from './tasks'

const set = {
  id: 'm',
  name: 'Фокус',
  version: 'v1',
  fields: [makeField('Внимание')],
  date: 1,
  comment: '',
}
const activity = {
  title: 'Код',
  icon: 'Sun',
  subject: '',
  minutes: 30,
  template: 'm',
  group: 'work',
  groupName: 'Работа',
  extraGroups: [{ id: 'study', name: 'Учёба' }],
}
const goal = { id: 'g', target: 'work', period: 'День', unit: 'мин', amount: 10, limit: 'Минимум' }
const plan = {
  id: 'p',
  date: '2026-01-02',
  start: 540,
  minutes: 10,
  name: 'Код',
  task: '',
  habit: false,
  repeat: 'Один раз',
  done: [],
  skip: [],
}
const project = {
  id: 'project',
  name: 'Проект',
  goal: '',
  activity: 'Код',
  state: 'Активен',
  from: '',
  until: '',
}
const task = {
  id: 't',
  title: 'Задача',
  code: '',
  project: 'project',
  activity: 'Код',
  parent: '',
  status: 'В планах',
  importance: 'P1',
  rank: 1,
  due: '',
  horizon: '',
  mode: 'S',
  area: '',
  kind: '',
  assignee: '',
  minutes: 20,
  energy: 5,
  focus: 5,
  dependencies: [],
}

function diary() {
  return schema.parse({
    days: [testDay],
    entries: [{ id: 'entry', activity, start: 1, duration: 1 }],
    catalog: [activity],
    projects: [project],
    tasks: [
      task,
      {
        ...task,
        id: 'child',
        rank: 2,
        parent: 't',
        requirement: 'Опциональная',
        dependencies: ['t'],
      },
    ],
    plans: [plan, { ...plan, id: 'habit', habit: true }, { ...plan, id: 'task', task: 't' }],
    customGroups: {
      work: { name: 'Работа', color: '#121212' },
      study: { name: 'Учёба', color: '#123456' },
    },
    goals: [goal, { ...goal, id: 'activity', target: 'Код' }],
    templates: [set, { ...set, version: 'v2', parent: 'v1' }],
    observations: [
      {
        id: 'o',
        version: 'v1',
        event: 'Фокус',
        at: 1,
        method: 'Быстро',
        answers: {},
        results: { Внимание: 0 },
      },
    ],
  })
}

test('изменение и удаление групп сохраняет снимки и переносит основную группу', () => {
  const d = diary()
  d.tasks[1].dependencies = []
  begin(d, activityFor(d, d.tasks[1]), 1)
  saveGroup(d, 'study', { name: 'Курс', color: '#223344' })
  expect(d.catalog[0].extraGroups?.[0].name).toBe('Курс')
  removeGroup(d, 'work')
  expect(d.catalog[0]).toMatchObject({
    group: 'study',
    groupName: 'Курс',
    groupColor: '#223344',
    extraGroups: [],
  })
  expect(d.timer?.activity).toEqual(activityFor(d, d.tasks[1]))
  expect(d.goals.map((g) => g.id)).toEqual(['activity'])
  removeGroup(d, 'study')
  expect(d.catalog[0].group).toBe('')
  expect(d.catalog[0].groupColor).toBeUndefined()
  expect(validate(d).entries[0].activity).toEqual(activity)
})

test('удаление дополнительной группы не меняет основную', () => {
  const d = diary()
  removeGroup(d, 'study')
  expect(d.catalog[0]).toMatchObject({ group: 'work', groupName: 'Работа', extraGroups: [] })
  expect(d.goals).toHaveLength(2)
})

test('удалённый набор не возвращается из прежних версий. История и открытый опрос сохраняются', () => {
  const d = diary()
  d.signals.focus = measurements(d)[0].key
  d.tasks[1].dependencies = []
  begin(d, activityFor(d, d.tasks[1]), 1)
  finish(d, 60001)
  d.pending!.next = structuredClone(d.catalog[0])
  removeTemplate(d, 'm')
  const restored = validate(JSON.parse(JSON.stringify(d)))
  expect(latest(restored.templates)).toEqual([])
  expect(restored.signals).toEqual({})
  expect(restored.catalog[0].template).toBeUndefined()
  expect(restored.pending?.version).toBe('v2')
  expect(restored.pending?.next?.template).toBeUndefined()
  expect(restored.observations).toEqual(d.observations)
  expect(measurements(restored)).toEqual([])
  expect(measurements(restored, restored.observations, true)[0].samples[0].value).toBe(0)
  expect(() => publishTemplate(d, { ...set, version: 'v3', parent: 'v2' })).toThrow()
})

test('публикация версии очищает только устаревшие назначения шкал', () => {
  const d = diary()
  d.signals.focus = measurements(d)[0].key
  publishTemplate(d, {
    ...set,
    version: 'v3',
    parent: 'v2',
    fields: [...set.fields, makeField('Силы')],
  })
  d.signals.energy = measurements(d)[1].key
  publishTemplate(d, { ...set, version: 'v4', parent: 'v3', fields: [makeField('Силы')] })
  expect(d.signals).toEqual({ energy: measurements(d)[0].key })
  expect(d.observations).toHaveLength(1)
})

test('удаление занятия затрагивает его планы и цели, но сохраняет одноимённые привычки и задачи', () => {
  const d = diary()
  removeActivity(d, 'Код')
  expect(d.catalog).toEqual([])
  expect(d.plans.map((p) => p.id)).toEqual(['habit', 'task'])
  expect(d.goals.map((g) => g.id)).toEqual(['g'])
  expect(d.projects[0].activity).toBe('')
  expect(d.tasks[0].activity).toBe('')
  expect(validate(d).entries[0].activity).toEqual(activity)
})

test('запуск задачи меняет только её статус, а остановка таймера сохраняет его', () => {
  const d = diary()
  const [parent, child] = d.tasks
  child.parent = ''
  const item = activityFor(d, parent)
  expect(parent.status).toBe('В планах')
  begin(d, d.catalog[0], 0)
  begin(d, activityFor(d, child), 0)
  expect(parent.status).toBe('В планах')
  switchTimer(d, item, 60000)
  expect(parent.status).toBe('В работе')
  expect(child.status).toBe('В планах')
  expect(timerTasks(d).has(child.id)).toBe(false)
  finish(d, 120000)
  expect(parent.status).toBe('В работе')
  expect(validate(JSON.parse(JSON.stringify(d))).tasks[0].status).toBe('В работе')
})

test('первая работа переводит проект в работу, все готовые задачи не завершают его автоматически', () => {
  const d = diary()
  d.projects[0].state = 'Не начат'
  const [parent, child] = d.tasks
  expect(validate(d).projects[0].state).toBe('Не начат')
  child.parent = ''
  expect(timerTasks(d).has(parent.id)).toBe(true)
  begin(d, activityFor(d, parent), 1000)
  expect(validate(d).projects[0].state).toBe('Активен')
  completeTask(d, parent.id, { at: 61000, timer: d.timer })
  completeTask(d, child.id, { at: 62000 })
  const saved = validate(d)
  expect(saved.tasks.every((t) => t.status === 'Готово')).toBe(true)
  expect(saved.projects[0].state).toBe('Активен')
  const previous = structuredClone(saved)
  expect(changeProjectState(saved, saved.projects[0], 'Завершён')).toBeUndefined()
  expect(validate(saved).projects[0].state).toBe('Завершён')
  expect(changeProjectState(saved, saved.projects[0], 'Активен')).toBeUndefined()
  expect(validate(saved)).toEqual(previous)
})

test('ручной возврат пустого проекта устойчив к перезагрузке, изменение в другой вкладке учитывается', () => {
  const d = diary()
  d.tasks = []
  const p = d.projects[0]
  p.state = 'Не начат'
  const original = { ...p }
  changeProjectState(d, original, 'Завершён')
  expect(changeProjectState(d, original, 'Активен')).toContain('изменился')
  const restored = validate(JSON.parse(JSON.stringify(d)))
  expect(restored.projects[0].state).toBe('Завершён')
  changeProjectState(restored, restored.projects[0], 'Активен')
  expect(validate(restored).projects[0].state).toBe('Активен')
})

test('ручные записи и вложенные задачи начинают проект, сохраняя паузу и завершение', () => {
  const d = diary()
  const p = d.projects[0]
  d.tasks[1].project = ''
  d.tasks[1].dependencies = []
  d.entries[0].links = { child: 'В работе' }
  p.state = 'Не начат'
  expect(validate(d).projects[0].state).toBe('Активен')
  for (const state of ['Активен', 'Пауза', 'Завершён'] as const) {
    p.state = state
    expect(validate(d).projects[0].state).toBe(state)
    expect(timerTasks(d).has('child')).toBe(state === 'Активен')
  }
})

test('обязательная подзадача внутри опциональной блокирует всех родителей и проект', () => {
  const d = diary()
  const [parent, child] = d.tasks
  expect(parent.requirement).toBe('Обязательная')
  expect(child.requirement).toBe('Опциональная')
  parent.requirement = 'Опциональная'
  const nested = { ...parent, id: 'nested', rank: 3, parent: child.id, title: 'Источники' }
  nested.requirement = 'Обязательная'
  d.tasks.push(nested)
  const open = requiredWork(d.tasks)
  expect(open.parents.get(parent.id)).toEqual([nested])
  expect(open.parents.get(child.id)).toEqual([nested])
  expect(open.projects.get(project.id)).toEqual([nested])
  nested.project = ''
  expect(requiredWork(d.tasks).projects.get(project.id)).toEqual([nested])

  const done = { ...d.projects[0], state: 'Завершён' as const }
  expect(saveProject(d, done)).toContain('Источники')
  expect(d.projects[0].state).toBe('Активен')
  parent.status = 'В работе'
  const before = structuredClone(d)
  const answer = { ...d.observations[0], id: 'result', version: 'v2' }
  expect(completeTask(d, parent.id, { at: 60000, timer: d.timer, answer })).toContain('Источники')
  expect(d).toEqual(before)
  completeTask(d, nested.id, { at: 90000 })
  expect(parent.status).toBe('В работе')
  expect(d.projects[0].state).toBe('Активен')
  completeTask(d, parent.id, { at: 120000, timer: d.timer })
  expect(parent.status).toBe('Готово')
  expect(child.status).toBe('В планах')
  expect(saveProject(d, done)).toBeUndefined()
  expect(d.projects[0].state).toBe('Завершён')
  expect(reopenTask(d, taskHistory(d, nested))).toContain('задачу')
  expect(nested.status).toBe('Готово')
  expect(reopenTask(d, taskHistory(d, parent))).toBeUndefined()
  expect(reopenTask(d, taskHistory(d, nested))).toContain('проект')
  saveProject(d, { ...done, state: 'Активен' })
  expect(reopenTask(d, taskHistory(d, nested))).toBeUndefined()
  expect(nested.status).toBe('В планах')
})

test('отмена завершения обнуляет все дни, замеры и отметки плана только выбранной задачи', () => {
  const d = diary()
  const [task, other] = d.tasks
  const original = structuredClone(d)
  other.parent = ''
  begin(d, activityFor(d, task), 0)
  closeDayTimers(d, 120000)
  switchTimer(d, d.pausedTimers[0].id, 86400000)
  completeTask(d, task.id, {
    at: 86460000,
    timer: d.timer,
    answer: { ...d.observations[0], id: 'result', version: 'v2' },
  })
  expect(recordedTaskTimes(d.entries).get(task.id)).toBe(180000)
  other.parent = task.id
  d.observations.push(
    { ...d.observations[0], id: 'old', session: d.entries[1].id },
    { ...d.observations[0], id: 'without-time', taskId: task.id },
  )
  d.plans[2].done.push('2026-01-02')
  begin(d, activityFor(d, other), 86470000)
  const timer = structuredClone(d.timer)
  const history = taskHistory(d, task)
  expect(history.entryCount).toBe(2)
  expect(history.observationCount).toBe(3)
  expect(reopenTask(d, history)).toBeUndefined()
  const restored = validate(JSON.parse(JSON.stringify(d)))
  expect(restored.entries).toEqual(original.entries)
  expect(restored.observations).toEqual(original.observations)
  expect(restored.plans).toEqual(original.plans)
  expect(restored.tasks[0]).toEqual(original.tasks[0])
  expect(restored.tasks[1].parent).toBe(task.id)
  expect(restored.timer).toEqual(timer)
  expect(timerTasks(restored).has('child')).toBe(false)
})

test('отмена сохраняет общие записи, чужие замеры и одноимённые задачи', () => {
  const d = diary()
  const [task, other] = d.tasks
  task.status = 'Готово'
  const entry = d.entries[0]
  entry.links = { t: 'Готово', child: 'В работе' }
  entry.note = 'Оставить'
  d.entries.push(
    { ...entry, id: 'shared', activity: activityFor(d, task), links: { child: 'В работе' } },
    { ...entry, id: 'other', activity: activityFor(d, other), links: { t: 'В работе' } },
    { ...entry, id: 'activity', links: { t: 'В работе' } },
  )
  d.observations.push(
    { ...d.observations[0], id: 'joint', session: 'shared' },
    { ...d.observations[0], id: 'child', session: 'other', taskId: other.id },
    { ...d.observations[0], id: 'task', session: 'shared', taskId: task.id },
  )
  expect(reopenTask(d, taskHistory(d, task))).toBeUndefined()
  const saved = validate(d)
  expect(saved.entries).toHaveLength(4)
  expect(saved.entries[0].note).toBe('Оставить')
  expect(saved.entries[1].activity.taskId).toBeUndefined()
  expect(saved.entries[2].activity.taskId).toBe(other.id)
  expect(saved.observations.map((o) => o.id)).toEqual(['o', 'joint', 'child'])
  expect(recordedTaskTimes(saved.entries)).toEqual(new Map([[other.id, 180000]]))
  expect(saved.tasks.map((t) => t.status)).toEqual(['В планах', 'В работе'])
})

test('изменения после предупреждения и незаконченный опрос исключают частичное удаление', () => {
  const d = diary()
  const task = d.tasks[0]
  completeTask(d, task.id, { at: 60000 })
  const history = taskHistory(d, task)
  d.entries.push({ ...d.entries[0], id: 'new', activity: activityFor(d, task) })
  const after = structuredClone(d)
  expect(reopenTask(d, history)).toContain('изменилась')
  expect(d).toEqual(after)
  d.pending = { id: 'entry', version: 'v1', queue: [{ id: 'new', version: 'v2' }] }
  const pending = structuredClone(d)
  expect(reopenTask(d, taskHistory(d, task))).toContain('опрос')
  expect(d).toEqual(pending)
  expect(validate(d).tasks[0].status).toBe('Готово')
})

test('у копии собственный код, приоритет, шаги и зависимости без истории оригинала', () => {
  const d = diary()
  const [source, child] = d.tasks
  source.code = 'T-1'
  source.pomodoro = { repeats: 2, steps: [{ subtaskId: child.id, title: child.title, minutes: 5 }] }
  source.status = 'Готово'
  d.entries[0].activity = activityFor(d, source)
  const before = structuredClone(d)
  const copy = draftTaskCopy(d.tasks, source)
  expect(copy.id).not.toBe(source.id)
  expect(copy).toMatchObject({
    title: source.title + ' — копия',
    code: '',
    rank: 3,
    status: 'В планах',
  })
  expect(copy.pomodoro?.steps).toEqual([{ title: child.title, minutes: 5 }])
  expect(taskError(d.tasks, copy)).toBeUndefined()
  expect(completionConflict(d, { ...d, tasks: [...d.tasks, copy] })).toBeUndefined()
  copy.pomodoro!.steps[0].minutes = 42
  copy.dependencies.push(source.id)
  expect(d).toEqual(before)
  d.tasks.push(copy)
  expect(draftTaskCopy(d.tasks, source).title).toBe(copy.title + ' 2')
  expect(validate(d).tasks.at(-1)?.status).toBe('В планах')
  expect(recordedTaskTimes(d.entries).has(copy.id)).toBe(false)
})

test('копии сохраняют старые статусы, новые конфликтующие связи и завершения отклоняются', () => {
  const d = diary()
  const [parent, child] = d.tasks
  child.requirement = 'Обязательная'
  const completed = { ...parent, status: 'Готово' as const }
  const after = { ...d, tasks: [completed, child] }
  expect(completionConflict(d, after)).toContain('обязательную задачу')
  const copy = validate(JSON.parse(JSON.stringify(after)))
  expect(copy.tasks[0].status).toBe('Готово')
  expect(completionConflict(copy, after)).toBeUndefined()
  const optional = { ...child, requirement: 'Опциональная' as const }
  expect(completionConflict({ ...d, tasks: [completed, optional] }, after)).toContain('верните')
  expect(
    completionConflict(d, { ...d, projects: [{ ...d.projects[0], state: 'Завершён' }] }),
  ).toContain('обязательные')
  const unrelated = { ...parent, id: 'other', project: '', parent: '', dependencies: [child.id] }
  expect(requiredWork([...d.tasks, unrelated]).parents.has(unrelated.id)).toBe(false)
})

test('завершение после отбоя использует прошлую запись ровно один раз и сохраняет метрики', () => {
  const d = diary()
  d.tasks[1].parent = ''
  begin(d, activityFor(d, d.tasks[0]), 0)
  closeDayTimers(d, 120000)
  const session = d.entries.at(-1)!
  const answer = { ...d.observations[0], id: 'result', version: 'v2' }
  const draft = { at: 540000, timer: d.pausedTimers[0], answer }
  completeTask(d, 't', draft)
  completeTask(d, 't', draft)
  expect(d.entries).toHaveLength(2)
  expect(session.duration).toBe(2)
  expect(d.pausedTimers).toHaveLength(0)
  expect(d.pending).toBeUndefined()
  expect(d.tasks[0].status).toBe('Готово')
  expect(d.observations).toHaveLength(2)
  expect(validate(d).observations[1]).toMatchObject({
    taskId: 't',
    event: 'Задача',
    session: session.id,
    at: draft.at,
  })
  removeTask(d, 't')
  expect(d.observations[1].taskId).toBeUndefined()
  expect(d.observations[1].results).toEqual(answer.results)
})

test('смена интервала или набора во второй вкладке не завершает задачу по старой форме', () => {
  const d = diary()
  d.tasks[1].parent = ''
  begin(d, activityFor(d, d.tasks[0]), 0)
  const timer = structuredClone(d.timer)
  const answer = { ...d.observations[0], id: 'result', version: 'v2' }
  togglePause(d, 2000)
  togglePause(d, 3000)
  expect(completeTask(d, 't', { at: 1000, timer, answer })).toContain('Таймер изменился')
  removeTemplate(d, 'm')
  expect(completeTask(d, 't', { at: 4000, timer: d.timer, answer })).toContain('Набор метрик изменился')
  expect(d.tasks[0].status).toBe('В работе')
  expect(d.timer?.intervals).toEqual([
    [0, 2000],
    [3000, null],
  ])
  expect(d.observations).toHaveLength(1)
  expect(d.entries).toHaveLength(1)
})

test('унаследованный опрос доступен новой сессии, старый таймер без опроса сохраняет свои настройки', () => {
  const d = diary()
  const [parent, child] = d.tasks
  child.dependencies = []
  child.activity = ''
  child.project = ''
  parent.activity = ''
  parent.project = ''
  begin(d, activityFor(d, child), 0)
  expect(d.timer?.activity.group).toBe('')
  togglePause(d, 60000)
  parent.project = 'project'
  expect(taskSurvey(d, child)?.form.version).toBe('v2')
  expect(taskSurvey(d, child, d.timer)).toBeUndefined()
  finish(d, 120000)
  expect(d.pending).toBeUndefined()
  expect(d.entries.at(-1)?.activity.group).toBe('')
  begin(d, activityFor(d, child), 180000)
  expect(d.timer?.activity.extraGroups).toEqual(activity.extraGroups)
  finish(d, 240000)
  expect(d.pending?.version).toBe('v2')
})

test('опрос берётся из занятия проекта, а посторонние и архивные наборы не включают опрос', () => {
  const d = diary()
  const t = d.tasks[0]
  t.activity = ''
  expect(taskSurvey(d, t)?.form.version).toBe('v2')
  t.project = ''
  expect(taskSurvey(d, t)).toBeUndefined()
  const answer = { ...d.observations[0], id: 'result', version: 'v2' }
  expect(completeTask(d, t.id, { at: 100, answer })).toContain('Набор метрик изменился')
  expect(t.status).toBe('В планах')
  t.activity = 'Код'
  d.templates.at(-1)!.archived = true
  expect(taskSurvey(d, t)).toBeUndefined()
})

test('завершение без метрик сохраняет интервалы без паузы и блокирует повторный запуск из плана', () => {
  const d = diary()
  d.tasks[1].parent = ''
  const item = activityFor(d, d.tasks[0])
  begin(d, item, 0)
  togglePause(d, 60000)
  togglePause(d, 480000)
  completeTask(d, 't', { at: 600000, timer: d.timer })
  expect(d.entries.at(-1)).toMatchObject({
    duration: 3,
    intervals: [
      [0, 60000],
      [480000, 600000],
    ],
    links: { t: 'Готово' },
  })
  expect(d.pending).toBeUndefined()
  expect(d.observations).toHaveLength(1)
  begin(d, item, 601000)
  expect(d.timer).toBeUndefined()
  begin(d, activityFor(d, d.tasks[1]), 602000)
  switchTimer(d, item, 603000)
  expect(d.timer?.activity.taskId).toBe('child')
  expect(d.pausedTimers).toHaveLength(0)
})

test('старые открытые и отложенные таймеры восстанавливают список по идентификаторам задач', () => {
  const d = diary()
  const timer = { activity: activityFor(d, d.tasks[0]), intervals: [[100, null]], notified: false }
  const paused = { activity: activityFor(d, d.tasks[1]), intervals: [[0, 100]], notified: false }
  const loaded = validate({ ...d, timer, pausedTimers: [paused] })
  expect(loaded.tasks.map((t) => t.status)).toEqual(['В работе', 'В работе'])
  expect(d.tasks.map((t) => t.status)).toEqual(['В планах', 'В планах'])
})

test('архив учитывает работу по прямой записи и связи, сохраняя завершённые задачи', () => {
  const d = diary()
  d.entries[0].activity.taskId = 't'
  d.entries[0].activity.title = 'Прежнее название'
  d.entries[0].links = { child: 'В работе' }
  expect(validate(d).tasks.map((t) => t.status)).toEqual(['В работе', 'В работе'])
  d.tasks[0].status = 'Готово'
  delete d.entries[0].links
  expect(validate(d).tasks.map((t) => t.status)).toEqual(['Готово', 'В планах'])
})

test('удаление задачи освобождает подзадачи и сохраняет время старой сессии', () => {
  const d = diary()
  d.timer = {
    id: 'legacy',
    activity: activityFor(d, d.tasks[0]),
    intervals: [[1, null]],
    notified: false,
  }
  d.entries[0].links = { t: 'Готово', child: 'В работе' }
  d.entries[0].activity.taskId = 't'
  removeTask(d, 't')
  expect(d.tasks).toHaveLength(1)
  expect(d.tasks[0]).toMatchObject({ id: 'child', parent: '', dependencies: [] })
  expect(timerTasks(d).has('child')).toBe(true)
  expect(d.plans.map((p) => p.id)).toEqual(['p', 'habit'])
  expect(d.entries[0].links).toEqual({ child: 'В работе' })
  expect(d.entries[0].activity.taskId).toBeUndefined()
  expect(d.timer?.activity.taskId).toBeUndefined()
  finish(d, 60001)
  expect(validate(d).entries).toHaveLength(2)
  expect(d.entries[1].links).toBeUndefined()
})

test('правка меняет порядок замеров по времени и сохраняет связь с занятием', () => {
  const d = diary()
  const original = {
    ...d.observations[0],
    session: 'entry',
    id: 'linked',
    at: 10,
    results: { Внимание: 8 },
  }
  recordObservation(d, original)
  reviseObservation(d, { ...original, session: undefined, at: 0, results: { Внимание: 5 } })
  expect(d.observations.map((o) => o.id)).toEqual(['linked', 'o'])
  expect(d.observations[0].session).toBe('entry')
  expect(measurements(d)[0].samples.map((s) => s.value)).toEqual([5, 0])
  expect(() => reviseObservation(d, { ...original, id: 'deleted' })).toThrow()
})

test('можно исправить одно повторение и всю серию без потери отметок выполнения', () => {
  const d = diary()
  const first = d.plans[0]
  first.repeat = 'Ежедневно'
  first.done = [first.date, '2026-01-03']
  const occurrence = {
    ...first,
    id: 'new',
    date: '2026-01-10',
    repeat: 'Один раз' as const,
    done: [],
    skip: [],
  }
  savePlan(d, occurrence, { id: first.id, date: first.date })
  expect(first.skip).toEqual(['2026-01-02'])
  expect(occurrence.done).toEqual(['2026-01-10'])
  savePlan(d, { ...first, minutes: 15, done: [], skip: [] })
  expect(first).toMatchObject({ skip: ['2026-01-02'], done: ['2026-01-03'], minutes: 15 })
  expect(d.plans.filter((p) => p.id === first.id)).toHaveLength(1)
})

test('досрочное завершение с несколькими наборами проверяет все версии до записи', () => {
  const d = diary()
  d.tasks[1].parent = ''
  d.templates.push({ ...set, id: 'm2', version: 'v3' })
  d.catalog[0].extraTemplates = ['m2']
  begin(d, activityFor(d, d.tasks[0]), 0)
  const draft = {
    at: 60000,
    timer: d.timer,
    expectedVersions: ['v2', 'v3'],
    answer: ['v2', 'v3'].map((version) => ({ ...d.observations[0], id: version, version })),
  }
  const conflict = structuredClone(d)
  removeTemplate(conflict, 'm2')
  expect(completeTask(conflict, 't', draft)).toContain('Набор метрик изменился')
  expect(conflict.observations).toHaveLength(1)
  expect(conflict.timer).toBeDefined()
  completeTask(d, 't', draft)
  expect(d.pending).toBeUndefined()
  expect(d.entries).toHaveLength(2)
  expect(
    validate(d)
      .observations.slice(1)
      .map((o) => [o.taskId, o.session, o.version]),
  ).toEqual(['v2', 'v3'].map((v) => ['t', d.entries[1].id, v]))
})
