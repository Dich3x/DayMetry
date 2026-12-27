import { expect, test } from 'vitest'
import { validate, schema, type Activity } from './schema'
import { advanceSurvey, elapsed, finish, pauseTimer, switchTimer, unfinished } from './timer'
import { autoEndDay } from './schedule'
import { removeTask } from './tasks'
import { removeSession } from './history'
import { makeField, removeTemplate } from './survey'
import { removeGroup } from './activities'

const a: Activity = { title: 'Книга', subject: '', group: 'home', minutes: 45, icon: 'BookOpen' }
const b = { ...a, title: 'Прогулка' }
const minute = 60000
const form = {
  id: 'm',
  name: 'Опрос',
  version: 'v',
  date: 1,
  comment: '',
  fields: [makeField('Фокус')],
}

test('при переключениях идёт только выбранный таймер, рабочие интервалы суммируются', () => {
  const data = schema.parse({ entries: [], templates: [form] })
  switchTimer(data, { ...a, template: 'm' }, 0)
  data.timer!.notified = true
  const key = data.timer!.id
  switchTimer(data, b, 5 * minute)
  const walk = data.timer!.id
  switchTimer(data, b, 7 * minute)
  expect(data.timer!.id).toBe(walk)
  expect(data.pending).toBeUndefined()
  expect(data.entries).toHaveLength(0)
  expect(data.pausedTimers[0].intervals).toEqual([[0, 5 * minute]])
  const restored = validate(JSON.parse(JSON.stringify(data)))
  switchTimer(restored, key, 10 * minute)
  expect(restored.timer).toMatchObject({ id: key, notified: true })
  switchTimer(restored, b, 15 * minute)
  switchTimer(restored, a, 17 * minute)
  expect(unfinished(restored)).toHaveLength(2)
  finish(restored, 20 * minute, walk)
  finish(restored, 20 * minute, walk)
  expect(restored.timer!.id).toBe(key)
  expect(restored.entries[0].duration).toBe(7)
  finish(restored, 21 * minute)
  expect(restored.entries).toHaveLength(2)
  expect(restored.entries[1].duration).toBe(14)
  expect(restored.pending?.id).toBe(restored.entries[1].id)
  expect(unfinished(restored)).toHaveLength(0)
})

test('уже поставленный на паузу таймер не получает второго интервала при смене', () => {
  const data = schema.parse({ entries: [] })
  switchTimer(data, a, 0)
  pauseTimer(data.timer!, minute)
  switchTimer(data, b, 10 * minute)
  expect(data.pausedTimers[0].intervals).toEqual([[0, minute]])
  switchTimer(data, 'stale-id', 11 * minute)
  expect(data.timer?.activity.title).toBe(b.title)
  switchTimer(data, a, 12 * minute)
  expect(elapsed(data.timer!, 13 * minute)).toBe(2 * minute)
})

test('одноимённые задачи и занятие различаются, удаление связей сохраняет интервалы', () => {
  const data = schema.parse({
    entries: [],
    templates: [form],
    customGroups: { home: { name: 'Дом', color: '#123456' } },
  })
  switchTimer(data, { ...a, taskId: 'one', template: 'm' }, 0)
  const key = data.timer!.id
  switchTimer(data, { ...a, taskId: 'two' }, minute)
  switchTimer(data, { ...a }, 2 * minute)
  expect(unfinished(data)).toHaveLength(3)
  removeTemplate(data, 'm')
  removeTask(data, 'one')
  removeGroup(data, 'home')
  switchTimer(data, key, 10 * minute)
  expect(data.timer!.activity).toMatchObject({ group: '' })
  expect(data.timer!.activity.taskId).toBeUndefined()
  expect(data.timer!.activity.template).toBeUndefined()
  expect(data.timer!.intervals).toEqual([
    [0, minute],
    [10 * minute, null],
  ])
})

test('старый таймер сохраняет идентификатор, копия с открытым интервалом на паузе отклоняется', () => {
  const old = { entries: [], timer: { activity: a, intervals: [[7, null]], notified: false } }
  const data = validate(old)
  expect(data.timer?.id).toBe(validate(old).timer?.id)
  expect(data.pausedTimers).toEqual([])
  switchTimer(data, b, minute)
  expect(() => validate({ ...data, pausedTimers: [data.timer] })).toThrow()
  expect(() =>
    validate({ ...data, pausedTimers: [...data.pausedTimers, ...data.pausedTimers] }),
  ).toThrow()
})

test('запланированный в прежней версии запуск после опроса сохраняется', () => {
  const data = schema.parse({ entries: [], templates: [form] })
  switchTimer(data, { ...a, template: 'm' }, 0)
  finish(data, minute)
  const legacy = validate({ ...data, pending: { ...data.pending, next: b } })
  advanceSurvey(legacy, 2 * minute)
  expect(legacy.timer?.activity.title).toBe(b.title)
  expect(legacy.timer?.intervals).toEqual([[2 * minute, null]])
  expect(legacy.pending).toBeUndefined()
})

test('автоотбой закрывает все занятия, сохраняет открытый опрос и ставит остальные в очередь', () => {
  const now = Date.parse('2026-03-05T22:00')
  const data = schema.parse({
    entries: [],
    autoEnd: '23:00',
    days: [{ date: '2026-03-05', woke: '2026-03-05T08:30', end: '', bed: '', asleep: '', zone: 'UTC' }],
    templates: [form],
  })
  switchTimer(data, { ...a, template: 'm' }, now)
  switchTimer(data, { ...b, minMinutes: 30, minutes: null, template: 'm' }, now + 5 * minute)
  switchTimer(data, { ...a, title: 'Отдых', minMinutes: 45, template: 'm' }, now + 20 * minute)
  finish(data, now + 25 * minute, data.pausedTimers[1].id)
  const first = data.pending!.id
  autoEndDay(data, now + 90 * minute)
  autoEndDay(data, now + 120 * minute)
  expect(unfinished(data)).toHaveLength(0)
  expect(data.days[0].end).toBe('2026-03-05T23:00')
  expect(data.entries.map((e) => e.duration)).toEqual([5, 40, 15])
  const restored = validate(JSON.parse(JSON.stringify(data)))
  expect(restored.pending?.id).toBe(first)
  expect(() => removeSession(restored, restored.entries[1].id)).toThrow()
  for (const entry of restored.entries) {
    expect(restored.pending?.id).toBe(entry.id)
    advanceSurvey(restored, now + 120 * minute)
  }
  expect(restored.pending).toBeUndefined()
  expect(restored.timer).toBeUndefined()
})
