import { addTimerTask, testTask } from './testTask'
import { testDay } from './testDay'
import { expect, test } from 'vitest'
import { validate, schema, type Activity } from './schema'
import {
  advanceSurvey,
  begin,
  belowMinimum,
  closeDayTimers,
  elapsed,
  finish,
  hasUnfinishedActivities,
  togglePause,
  reachedMaximum,
  parkUnavailableTimer,
  switchTimer,
  timerStart,
  unfinished,
} from './timer'
import { autoEndDay, pauseOutsideDay } from './schedule'
import { canStartDay, hasOpenDay } from './day'
import { recordedTaskTimes, removeTask } from './tasks'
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

test('без открытого дня заблокированы запуск, смена, возобновление и отложенный старт', () => {
  const data = schema.parse({ entries: [] })
  const task = addTimerTask(data, a, 'one')
  const walk = addTimerTask(data, b)
  expect(hasOpenDay(data)).toBe(false)
  expect(canStartDay(data)).toBe(true)
  begin(data, task, 0)
  switchTimer(data, walk, 0)
  expect(unfinished(data)).toHaveLength(0)
  data.days.push({ ...testDay })
  begin(data, task, 0)
  switchTimer(data, walk, minute)
  togglePause(data, 2 * minute)
  const id = data.pausedTimers[0].id
  data.days[0].end = '1970-01-01T00:02'
  const before = structuredClone(data)
  togglePause(data, 3 * minute)
  switchTimer(data, walk, 3 * minute)
  switchTimer(data, task, 3 * minute)
  switchTimer(data, id, 3 * minute)
  data.pending = { id: 'legacy', version: 'v', next: task }
  advanceSurvey(data, 3 * minute)
  expect(data).toEqual(before)
  data.days.push({ ...testDay, date: '1970-01-02', woke: '1970-01-02T00:00' })
  switchTimer(data, id, 86400000)
  expect(data.timer!.id).toBe(id)
  expect(elapsed(data.timer!, 86400000)).toBe(minute)
})

test('таймер старого дневника без дня останавливается по расписанию один раз, с сохранением пауз', () => {
  const start = Date.parse('2026-03-05T19:40Z')
  const now = Date.parse('2026-03-06T08:00Z')
  const data = validate({
    entries: [],
    autoEnd: '23:00',
    timeZone: 'Europe/Moscow',
    timer: {
      activity: { ...a, taskId: 'one' },
      notified: false,
      intervals: [
        [start, start + 5 * minute],
        [start + 10 * minute, null],
      ],
    },
  })
  pauseOutsideDay(data, now)
  pauseOutsideDay(data, now + 2 * minute)
  expect(elapsed(data.timer!, now)).toBe(15 * minute)
  expect(data.timer!.intervals.at(-1)?.[1]).toBe(Date.parse('2026-03-05T20:00Z'))
  expect(data.days).toHaveLength(0)
  expect(data.entries).toHaveLength(0)
  expect(data.pending).toBeUndefined()
})

test('перенос задачи сохраняет точное время, минимум и максимум без повторного учёта дней', () => {
  const task = { ...a, taskId: 'one', minMinutes: 10, minutes: 20, template: 'm' }
  const data = schema.parse({ days: [testDay], entries: [], templates: [form] })
  switchTimer(data, addTimerTask(data, task), 0)
  const id = data.timer!.id
  togglePause(data, 4 * minute)
  togglePause(data, 9 * minute)
  closeDayTimers(data, 14 * minute + 200)
  const next = 24 * 60 * minute
  const restored = validate(JSON.parse(JSON.stringify(data)))
  expect(restored.timer).toBeUndefined()
  expect(restored.pending).toBeUndefined()
  expect(restored.entries[0].intervals).toEqual([
    [0, 4 * minute],
    [9 * minute, 14 * minute + 200],
  ])
  expect(hasUnfinishedActivities(restored)).toBe(false)
  closeDayTimers(restored, next)
  expect(restored.entries).toHaveLength(1)
  switchTimer(restored, task, 2 * next)
  const timer = restored.timer!
  expect(timer.id).toBe(id)
  expect(timerStart(timer)).toBe(0)
  expect(elapsed(timer, 2 * next)).toBe(9 * minute + 200)
  expect(belowMinimum(timer, 2 * next + minute - 201)).toBe(true)
  expect(belowMinimum(timer, 2 * next + minute - 200)).toBe(false)
  expect(reachedMaximum(timer, 2 * next + 11 * minute - 200)).toBe(true)
  finish(restored, 2 * next + 11 * minute - 200)
  expect(restored.entries.map((e) => e.duration)).toEqual([9, 11])
  expect(recordedTaskTimes(restored.entries).get('one')).toBe(20 * minute)
  expect(validate(restored).pending?.id).toBe(restored.entries[1].id)
})

test('автоотбой закрывает занятие и оставляет обе задачи на паузе без лишних опросов', () => {
  const now = Date.parse('2026-03-05T22:00Z')
  const data = schema.parse({
    entries: [],
    timeZone: 'UTC',
    autoEnd: '23:00',
    templates: [form],
    days: [{ date: '2026-03-05', woke: '2026-03-05T08:30', end: '', bed: '', asleep: '', zone: 'UTC' }],
  })
  switchTimer(data, addTimerTask(data, { ...a, template: 'm' }, 'one'), now)
  const id = data.timer!.id
  togglePause(data, now + 5 * minute)
  switchTimer(data, addTimerTask(data, a, 'two'), now + 25 * minute)
  data.pausedTimers.unshift({
    id: 'legacy',
    activity: b,
    intervals: [[now + 5 * minute, now + 25 * minute]],
    notified: false,
  })
  expect(hasUnfinishedActivities(data)).toBe(true)
  autoEndDay(data, now + 15 * 60 * minute)
  expect(hasUnfinishedActivities(data)).toBe(false)
  expect(data.timer).toBeUndefined()
  expect(data.pending).toBeUndefined()
  expect(data.entries.map((e) => e.duration)).toEqual([35, 20, 5])
  const restored = validate(data)
  expect(restored.pausedTimers.map((t) => elapsed(t, now + 86400000))).toEqual([35 * minute, 5 * minute])
  finish(restored, now + 86400000, id)
  expect(restored.entries).toHaveLength(3)
  expect(validate(restored).pending?.id).toBe(restored.entries[2].id)
  expect(restored.pausedTimers).toHaveLength(1)
})

test('отбой сразу после запуска не добавляет минуту, пустые интервалы разрешены только на паузе с переносом', () => {
  const data = schema.parse({ days: [testDay], entries: [] })
  switchTimer(data, addTimerTask(data, a, 'one'), minute)
  closeDayTimers(data, minute)
  const [parked] = validate(data).pausedTimers
  expect(data.entries).toHaveLength(0)
  expect(() => validate({ entries: [], timer: parked })).toThrow()
  expect(() => validate({ entries: [], pausedTimers: [{ ...parked, carry: undefined }] })).toThrow()
  finish(data, 5 * minute, parked.id)
  expect(data.entries).toHaveLength(0)
})

test('итог задачи учитывает ручные записи, каждую связь один раз и все запуски', () => {
  const data = schema.parse({
    days: [testDay],
    entries: [
      { id: 'm', activity: b, start: 5, duration: 7, links: { one: 'В работе', two: 'Готово' } },
    ],
  })
  const task = { ...a, taskId: 'one' }
  switchTimer(data, addTimerTask(data, task), 0)
  finish(data, minute + 500)
  switchTimer(data, task, 30 * minute)
  finish(data, 32 * minute)
  expect(recordedTaskTimes(data.entries)).toEqual(
    new Map([
      ['one', 10 * minute + 500],
      ['two', 7 * minute],
    ]),
  )
})

test('при переключениях идёт только выбранный таймер, рабочие интервалы суммируются', () => {
  const data = schema.parse({ days: [testDay], entries: [], templates: [form] })
  const first = addTimerTask(data, { ...a, template: 'm' })
  const second = addTimerTask(data, b)
  switchTimer(data, first, 0)
  data.timer!.notified = true
  const key = data.timer!.id
  switchTimer(data, second, 5 * minute)
  const walk = data.timer!.id
  switchTimer(data, second, 7 * minute)
  expect(data.timer!.id).toBe(walk)
  expect(data.pending).toBeUndefined()
  expect(data.entries).toHaveLength(0)
  expect(data.pausedTimers[0].intervals).toEqual([[0, 5 * minute]])
  const restored = validate(JSON.parse(JSON.stringify(data)))
  switchTimer(restored, key, 10 * minute)
  expect(restored.timer).toMatchObject({ id: key, notified: true })
  switchTimer(restored, second, 15 * minute)
  switchTimer(restored, first, 17 * minute)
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
  const data = schema.parse({ days: [testDay], entries: [] })
  const first = addTimerTask(data, a)
  const second = addTimerTask(data, b)
  switchTimer(data, first, 0)
  togglePause(data, minute)
  switchTimer(data, second, 10 * minute)
  expect(data.pausedTimers[0].intervals).toEqual([[0, minute]])
  switchTimer(data, 'stale-id', 11 * minute)
  expect(data.timer?.activity.title).toBe(b.title)
  switchTimer(data, first, 12 * minute)
  expect(elapsed(data.timer!, 13 * minute)).toBe(2 * minute)
})

test('одноимённые задачи и занятие различаются, удаление связей сохраняет интервалы', () => {
  const data = schema.parse({
    days: [testDay],
    entries: [],
    templates: [form],
    customGroups: { home: { name: 'Дом', color: '#123456' } },
  })
  switchTimer(data, addTimerTask(data, { ...a, template: 'm' }, 'one'), 0)
  const key = data.timer!.id
  switchTimer(data, addTimerTask(data, a, 'two'), minute)
  switchTimer(data, { ...a }, 2 * minute)
  expect(unfinished(data)).toHaveLength(2)
  removeTemplate(data, 'm')
  removeTask(data, 'one')
  removeGroup(data, 'home')
  switchTimer(data, key, 10 * minute)
  expect(data.timer!.activity.taskId).toBe('two')
  const detached = data.pausedTimers[0]
  expect(detached.activity).toMatchObject({ group: '' })
  expect(detached.activity.taskId).toBeUndefined()
  expect(detached.activity.template).toBeUndefined()
  expect(detached.intervals).toEqual([[0, minute]])
  finish(data, 10 * minute, key)
  expect(data.entries[0].duration).toBe(1)
})

test('старый таймер сохраняет идентификатор, копия с открытым интервалом на паузе отклоняется', () => {
  const old = {
    days: [testDay],
    entries: [],
    timer: { activity: a, intervals: [[7, null]], notified: false },
  }
  const data = validate(old)
  expect(data.timer?.id).toBe(validate(old).timer?.id)
  expect(data.pausedTimers).toEqual([])
  switchTimer(data, addTimerTask(data, b), minute)
  expect(() => validate({ ...data, pausedTimers: [data.timer] })).toThrow()
  expect(() =>
    validate({ ...data, pausedTimers: [...data.pausedTimers, ...data.pausedTimers] }),
  ).toThrow()
})

test('после опроса доступен отложенный запуск только существующей конечной задачи', () => {
  const data = schema.parse({ days: [testDay], entries: [], templates: [form] })
  switchTimer(data, addTimerTask(data, { ...a, template: 'm' }), 0)
  finish(data, minute)
  const walk = addTimerTask(data, b)
  const invalid = validate({ ...data, pending: { ...data.pending, next: b } })
  advanceSurvey(invalid, 2 * minute)
  expect(invalid.timer).toBeUndefined()
  const legacy = validate({ ...data, pending: { ...data.pending, next: walk } })
  advanceSurvey(legacy, 2 * minute)
  expect(legacy.timer?.activity.title).toBe(b.title)
  expect(legacy.timer?.intervals).toEqual([[2 * minute, null]])
  expect(legacy.pending).toBeUndefined()
})

test('автоотбой закрывает все занятия, сохраняет открытый опрос и ставит остальные в очередь', () => {
  const now = Date.parse('2026-03-05T22:00Z')
  const data = schema.parse({
    entries: [],
    timeZone: 'UTC',
    autoEnd: '23:00',
    days: [{ date: '2026-03-05', woke: '2026-03-05T08:30', end: '', bed: '', asleep: '', zone: 'UTC' }],
    templates: [form],
  })
  // Only journals written before task-only timers could store this combination.
  data.timer = {
    id: 'rest',
    activity: { ...a, title: 'Отдых', minMinutes: 45, template: 'm' },
    intervals: [[now + 20 * minute, null]],
    notified: false,
  }
  data.pausedTimers = [
    {
      id: 'walk',
      activity: { ...b, minMinutes: 30, minutes: null, template: 'm' },
      intervals: [[now + 5 * minute, now + 20 * minute]],
      notified: false,
    },
    {
      id: 'book',
      activity: { ...a, template: 'm' },
      intervals: [[now, now + 5 * minute]],
      notified: false,
    },
  ]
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

test('занятия без ID, удалённые задачи и родители не запускаются и не вытесняют текущий таймер', () => {
  const d = schema.parse({ entries: [], days: [testDay] })
  const parent = addTimerTask(d, a, 'parent')
  const other = addTimerTask(d, b)
  d.tasks.push({ ...testTask('child'), parent: 'parent', hidden: true, status: 'Готово' })
  const invalid = [a, parent, { ...b, taskId: 'missing' }]
  for (const target of invalid) {
    begin(d, target, 0)
    switchTimer(d, target, 0)
    expect(d.timer).toBeUndefined()
  }
  begin(d, other, 100)
  const before = structuredClone(d)
  for (const target of invalid) switchTimer(d, target, minute)
  expect(d).toEqual(before)
})

test('появление подзадачи и старое занятие допускают только сохранение времени', () => {
  for (const legacy of [true, false]) {
    const d = schema.parse({ entries: [], days: [testDay] })
    const target = addTimerTask(d, a, 'parent')
    begin(d, target, 0)
    if (legacy) delete d.timer!.activity.taskId
    else d.tasks.push({ ...testTask('child'), parent: 'parent' })
    const id = d.timer!.id
    togglePause(d, minute)
    togglePause(d, 2 * minute)
    parkUnavailableTimer(d, 3 * minute)
    switchTimer(d, id, 4 * minute)
    expect(d.timer).toBeUndefined()
    expect(d.pausedTimers[0].intervals).toEqual([[0, minute]])
    finish(d, 5 * minute, id)
    expect(d.entries[0].duration).toBe(1)
    expect(unfinished(d)).toHaveLength(0)
  }
})
