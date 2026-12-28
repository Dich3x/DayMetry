import { addTimerTask, testTask } from './testTask'
import { testDay } from './testDay'
import { expect, test } from 'vitest'
import { schema, validate } from './schema'
import { makeField, measurements } from './survey'
import { begin, finish, switchTimer } from './timer'
import { activityFor } from './tasks'

test('новый дневник и его копия не содержат заготовок', () => {
  const data = schema.parse({ entries: [] })
  expect(data).toMatchObject({
    catalog: [],
    customGroups: {},
    templates: [],
    observations: [],
    entries: [],
    goals: [],
    projects: [],
    projectPages: [],
    tasks: [],
    plans: [],
    days: [],
    signals: {},
  })
  expect(validate(JSON.parse(JSON.stringify(data)))).toEqual(data)
  expect(measurements(data)).toEqual([])
})

test('можно переключиться между задачами без каталога и опросников', () => {
  const data = schema.parse({ entries: [] })
  data.days.push({ ...testDay })
  const task = { ...testTask('one'), title: 'Проверить', minutes: 15 }
  const other = { ...task, id: 'two', title: 'Записать' }
  data.tasks.push(task, other)
  const a = activityFor(data, task)
  const b = activityFor(data, other)
  begin(data, a, 0)
  switchTimer(data, b, 60000)
  expect(data.pending).toBeUndefined()
  expect(data.timer?.activity.taskId).toBe('two')
  expect(data.entries).toHaveLength(0)
  expect(data.pausedTimers[0].activity.taskId).toBe('one')
  finish(data, 120000)
  finish(data, 120000, data.pausedTimers[0].id)
  expect(validate(data).entries).toHaveLength(2)
  expect(data.observations).toHaveLength(0)
})

test('только назначенный шаблон запускает опрос после занятия', () => {
  const form = {
    id: 't',
    name: 'Опрос',
    version: 'v1',
    date: 1,
    comment: '',
    fields: [makeField('Фокус')],
  }
  const data = schema.parse({
    entries: [],
    days: [testDay],
    templates: [form, { ...form, version: 'v2' }],
  })
  const a = { title: 'Книга', subject: '', group: '', minutes: 20, icon: 'BookOpen' as const }
  const choice = addTimerTask(data, a)
  begin(data, choice, 0)
  finish(data, 60000)
  expect(data.pending).toBeUndefined()
  data.catalog[0].template = 't'
  begin(data, activityFor(data, data.tasks[0]), 60000)
  finish(data, 120000)
  expect(data.timer).toBeUndefined()
  expect(data.pending?.version).toBe('v2')
  expect(data.pending?.next).toBeUndefined()
  expect(() => validate({ ...data, templates: [] })).toThrow()
})

test('метрики с одинаковым названием различаются по шаблону и единице измерения', () => {
  const form = {
    id: 'a',
    name: 'Чтение',
    version: 'v1',
    date: 1,
    comment: '',
    fields: [makeField('Оценка')],
  }
  const data = schema.parse({
    entries: [],
    templates: [form, { ...form, id: 'b', name: 'Сон', version: 'sleep' }, { ...form, version: 'v2' }],
    observations: ['v1', 'sleep', 'v2'].map((version, i) => ({
      id: String(i),
      version,
      at: i,
      event: 'Замер',
      method: 'Быстро',
      answers: {},
      results: { Оценка: i },
    })),
  })
  expect(measurements(data).map((m) => m.samples.map((s) => s.value))).toEqual([[0, 2], [1]])
  data.templates.push({ ...form, version: 'v3', fields: [{ ...makeField('Оценка'), unit: 'баллы' }] })
  expect(measurements(data)[0].samples).toHaveLength(0)
})
