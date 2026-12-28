import { addTimerTask } from './testTask'
import { testDay } from './testDay'
import { expect, test } from 'vitest'
import { activity, schema, validate, type Activity } from './schema'
import { belowMinimum, togglePause, reachedMaximum, switchTimer } from './timer'
import { timeLabel, timeMode, timeProgress } from './timeLimits'

const walk: Activity = { title: 'Прогулка', subject: '', group: '', minutes: 30, icon: 'Sun' }

test('старое время остаётся максимумом, а одинаковые границы дают точное время', () => {
  const data = validate({
    entries: [],
    catalog: [walk],
    timer: { activity: walk, intervals: [[0, null]], notified: false },
  })
  expect(timeMode(data.catalog[0])).toBe('maximum')
  expect(timeLabel(data.timer!.activity)).toBe('до 30 мин')
  expect(belowMinimum(data.timer!, 0)).toBe(false)
  expect(reachedMaximum(data.timer!, 30 * 60000)).toBe(true)
  expect(timeLabel({ minutes: 30, minMinutes: 30 })).toBe('30 мин')
  expect(timeLabel({ minutes: null, minMinutes: 5 })).toBe('от 5 мин')
  expect(timeLabel({ minutes: 45, minMinutes: 15 })).toBe('15–45 мин')
  expect(timeLabel({ minutes: null })).toBe('Без ограничения')
})

test('проверка границ при загрузке дневника', () => {
  expect(activity.safeParse({ ...walk, minMinutes: 31 }).success).toBe(false)
  expect(activity.safeParse({ ...walk, minMinutes: 0 }).success).toBe(false)
  expect(activity.safeParse({ ...walk, minutes: 0 }).success).toBe(false)
  expect(activity.safeParse({ ...walk, minMinutes: 30 }).success).toBe(true)
})

test('точное время сравнивается до округления, после восстановления и без паузы', () => {
  const data = schema.parse({ days: [testDay], entries: [] })
  switchTimer(data, addTimerTask(data, { ...walk, minMinutes: 1, minutes: 1 }), 0)
  togglePause(data, 20000)
  const restored = validate(JSON.parse(JSON.stringify(data)))
  const timer = restored.timer!
  expect(belowMinimum(timer, 100000)).toBe(true)
  togglePause(restored, 100000)
  expect(belowMinimum(timer, 139999)).toBe(true)
  expect(reachedMaximum(timer, 139999)).toBe(false)
  expect(belowMinimum(timer, 140000)).toBe(false)
  expect(reachedMaximum(timer, 140000)).toBe(true)
  expect(timeProgress(timer.activity, 60)).toBe('Время вышло · сверх плана 0:00')
})

test('без верхней границы нет просрочки и сигнала об окончании', () => {
  const data = schema.parse({ days: [testDay], entries: [] })
  switchTimer(data, addTimerTask(data, { ...walk, minutes: null, minMinutes: 1 }), 0)
  const timer = data.timer!
  expect(timeProgress(timer.activity, 59)).toBe('До минимума 0:01')
  expect(timeProgress(timer.activity, 60)).toBe('Минимум достигнут')
  expect(reachedMaximum(timer, 9000000)).toBe(false)
  expect(timeProgress({ minutes: null }, 9000)).toBe('')
})
