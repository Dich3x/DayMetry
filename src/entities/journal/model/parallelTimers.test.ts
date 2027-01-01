import { expect, test } from 'vitest'
import { testDay } from './testDay'
import { addTimerTask } from './testTask'
import { validate, type Activity } from './schema'
import { configuration, journalPart, joinBranches, resumeSnapshot } from './branches'
import { distribution } from './activities'
import { clip, dayEntries, progress } from './plans'
import { startOrder, timerTasks, recordedTaskTimes } from './tasks'
import { scheduleEntries, totalMinutes } from './intervals'
import {
  begin,
  elapsed,
  finish,
  switchTimer,
  togglePause,
  parkUnavailableTimer,
  closeDayTimers,
} from './timer'

const minute = 60000
const a: Activity = { title: 'Код', group: 'work', minutes: null, subject: '', icon: 'Sun' }
function setup() {
  const d = validate({ entries: [], days: [testDay], timeZone: 'Europe/Moscow' })
  const task = addTimerTask(d, a, 'task')
  return { d, task, activity: d.catalog[0] }
}

test('совпадающие два часа задачи и занятия дают два часа в отчёте, группе и цели', () => {
  const { d, task, activity } = setup()
  const start = Date.parse('2026-06-02T10:00')
  begin(d, activity, start)
  begin(d, task, start)
  const end = start + 120 * minute
  const restored = joinBranches(configuration(d), journalPart(d))
  finish(restored, end, restored.activityTimer!.id)
  expect(elapsed(restored.timer!, end)).toBe(120 * minute)
  finish(restored, end)
  expect(restored.entries).toHaveLength(2)
  expect(recordedTaskTimes(restored.entries).get('task')).toBe(120 * minute)
  expect(totalMinutes(restored.entries)).toBe(120)
  expect(distribution(restored.entries)[0].minutes).toBe(120)
  expect(
    progress(
      restored,
      {
        id: 'goal',
        activityId: activity.id,
        target: 'Код',
        period: 'День',
        unit: 'мин',
        limit: 'Минимум',
        amount: 120,
      },
      '2026-06-02',
    ),
  ).toBe(120)
})

test('независимые паузы и частичное пересечение учитываются до и после остановки', () => {
  const { d, task, activity } = setup()
  switchTimer(d, task, 10 * minute)
  switchTimer(d, activity, 0)
  const id = d.activityTimer!.id
  togglePause(d, 20 * minute, id)
  togglePause(d, 30 * minute)
  expect(totalMinutes(scheduleEntries(d))).toBe(30)
  switchTimer(d, id, 40 * minute)
  switchTimer(d, task, 50 * minute)
  finish(d, 60 * minute, id)
  finish(d, 75 * minute)
  expect(d.entries.map((e) => e.duration)).toEqual([40, 45])
  expect(totalMinutes(d.entries)).toBe(65)
  expect(totalMinutes(clip(d.entries, 15 * minute, 55 * minute))).toBe(30)
})

test('переключение занятий, восстановление и отбой не теряют задачу и не удваивают её интервалы', () => {
  const { d, task, activity } = setup()
  const other = { ...a, id: 'other', title: 'Письмо' }
  d.catalog.push(other)
  switchTimer(d, activity, 0)
  switchTimer(d, task, minute)
  switchTimer(d, other, 2 * minute)
  switchTimer(d, activity, 3 * minute)
  expect(d.timer?.intervals).toEqual([[minute, null]])
  expect(d.activityTimer?.intervals).toEqual([
    [0, 2 * minute],
    [3 * minute, null],
  ])
  const restored = resumeSnapshot(validate(d), 5 * minute)
  expect(totalMinutes(scheduleEntries(restored))).toBe(5)
  closeDayTimers(restored, 10 * minute)
  expect(restored.activityTimer).toBeUndefined()
  expect(restored.pausedTimers).toHaveLength(1)
  expect(restored.entries).toHaveLength(3)
  expect(totalMinutes(scheduleEntries(restored))).toBe(5)
})

test('закрытые интервалы видны по своим датам, в том числе после перезапуска, до и после остановки', () => {
  const { d, task } = setup()
  const start = Date.parse('2026-05-01T23:50')
  switchTimer(d, task, start)
  togglePause(d, start + 15 * minute)
  const restored = validate(JSON.parse(JSON.stringify(d)))
  const check = () => {
    expect(dayEntries(restored, '2026-05-01').map((e) => e.duration)).toEqual([10])
    expect(dayEntries(restored, '2026-05-02').map((e) => e.duration)).toEqual([5])
  }
  check()
  finish(restored, start + 100 * minute)
  check()
})

test('окно в часовом поясе расписания проверяется при каждом запуске, текущая работа не прерывается', () => {
  const { d, task } = setup()
  const t = d.tasks[0]
  t.startFrom = '16:00'
  t.startUntil = '18:00'
  const before = Date.parse('2026-06-01T12:59:59Z')
  const after = Date.parse('2026-06-01T15:01Z')
  begin(d, task, before)
  expect(d.timer).toBeUndefined()
  expect(timerTasks(d, before + 1000).has(t.id)).toBe(true)
  expect(timerTasks(d, after - 1).has(t.id)).toBe(true)
  expect(timerTasks(d, after).has(t.id)).toBe(false)
  switchTimer(d, task, before + 1000)
  parkUnavailableTimer(d, after)
  expect(d.timer?.intervals[0][1]).toBeNull()
  togglePause(d, after)
  switchTimer(d, d.timer!.id, after + minute)
  togglePause(d, after + minute)
  expect(d.timer!.intervals).toHaveLength(1)
  expect(startOrder(t, '2026-06-01') < startOrder({ ...t, startFrom: '17:00' }, '2026-06-01')).toBe(
    true,
  )
  expect(() => validate({ ...d, tasks: [{ ...t, startUntil: '15:59' }] })).toThrow()
})

test('одновременная ссылка на задачу в занятии не удваивает её собственные часы', () => {
  const { d, task, activity } = setup()
  const start = Date.parse('2026-06-01T10:00Z')
  switchTimer(d, activity, start)
  switchTimer(d, task, start)
  finish(d, start + 15 * minute, d.activityTimer!.id)
  d.entries[0].links = { task: 'В работе' }
  expect(recordedTaskTimes(d.entries, [d.timer!], start + 20 * minute).get('task')).toBe(
    20 * minute,
  )
  finish(d, start + 20 * minute)
  expect(recordedTaskTimes(d.entries).get('task')).toBe(20 * minute)
})
