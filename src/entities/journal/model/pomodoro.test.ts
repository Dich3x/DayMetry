import { addTimerTask } from './testTask'
import { testDay } from './testDay'
import { expect, test } from 'vitest'
import { pomodoro, positionAt } from './pomodoro'
import { schema, validate, type Activity } from './schema'
import { autoEndDay } from './schedule'
import { advanceStep, belowMinimum, currentStep, togglePause, switchTimer, syncPomodoro } from './timer'
import { makeField } from './survey'

const minute = 60000
const work = { title: 'Работа', minMinutes: 15, minutes: 45 }
const rest = { title: 'Отдых', minutes: 5 }
const plan = { steps: [work, rest], repeats: 3 }
const item: Activity = {
  title: 'План',
  group: '',
  subject: '',
  icon: 'Sun',
  taskId: 'parent',
  minutes: null,
  pomodoro: plan,
}

test('нельзя сохранить пустую последовательность, некорректное время или число кругов', () => {
  for (const repeats of [0, -1, 1.5])
    expect(pomodoro.safeParse({ ...plan, repeats }).success).toBe(false)
  for (const steps of [[], [{ ...work, title: '  ' }], [{ ...work, minutes: 5 }]])
    expect(pomodoro.safeParse({ ...plan, steps }).success).toBe(false)
  const data = schema.parse({ days: [testDay], entries: [] })
  switchTimer(data, addTimerTask(data, item), 0)
  data.timer!.step = { index: 6, startMs: 0 }
  expect(() => validate(data)).toThrow()
})

test('пропущенные круги не сдвигают границы, включая последний миллисекундный интервал', () => {
  expect(positionAt(plan, 45 * minute - 1)).toMatchObject({ number: 1, round: 1, current: work })
  expect(positionAt(plan, 45 * minute)).toMatchObject({ number: 2, next: work, elapsedMs: 0 })
  expect(positionAt(plan, 150 * minute - 1)).toMatchObject({
    number: 2,
    round: 3,
    current: rest,
    complete: false,
    elapsedMs: 5 * minute - 1,
  })
  expect(positionAt(plan, 200 * minute)).toMatchObject({ complete: true, startMs: 150 * minute })
})

test('переходы по времени останавливаются на ручном шаге, пауза не засчитывается в минимум', () => {
  const data = schema.parse({ days: [testDay], entries: [] })
  const steps = [
    rest,
    { title: 'Разминка', minutes: null, minMinutes: 5 },
    { title: 'Бег', minutes: null },
  ]
  switchTimer(data, addTimerTask(data, { ...item, pomodoro: { steps, repeats: 1 } }), 0)
  const timer = data.timer!
  expect(syncPomodoro(data, 7 * minute)).toContain('Разминка')
  expect(syncPomodoro(data, 7 * minute)).toBeUndefined()
  togglePause(data, 7 * minute)
  expect(belowMinimum(timer, 100 * minute)).toBe(true)
  togglePause(data, 100 * minute)
  expect(belowMinimum(timer, 103 * minute - 1)).toBe(true)
  expect(belowMinimum(timer, 103 * minute)).toBe(false)
  advanceStep(data, timer.id, 1, 103 * minute)
  advanceStep(data, timer.id, 1, 104 * minute)
  expect(currentStep(timer, 200 * minute)).toMatchObject({ index: 2, elapsedMs: 97 * minute })
  advanceStep(data, timer.id, 2, 200 * minute)
  expect(data.entries[0].duration).toBe(107)
})

test('поздний запуск после паузы закрывает сессию в точный момент и открывает один опрос', () => {
  const form = {
    id: 'm',
    name: 'Опрос',
    version: 'v',
    date: 1,
    comment: '',
    fields: [makeField('Фокус')],
  }
  const data = schema.parse({ days: [testDay], entries: [], templates: [form] })
  switchTimer(data, addTimerTask(data, { ...item, template: form.id }), 0)
  const id = data.timer!.id
  advanceStep(data, id, 0, 20 * minute)
  togglePause(data, 22 * minute)
  togglePause(data, 32 * minute)
  const restored = validate(JSON.parse(JSON.stringify(data)))
  expect(syncPomodoro(restored, 220 * minute)).toContain('Завершено')
  expect(syncPomodoro(restored, 220 * minute)).toBeUndefined()
  expect(restored.timer).toBeUndefined()
  expect(restored.entries).toHaveLength(1)
  expect(restored.entries[0]).toMatchObject({
    duration: 125,
    intervals: [
      [0, 22 * minute],
      [32 * minute, 135 * minute],
    ],
    links: { parent: 'В работе' },
  })
  expect(restored.pending).toEqual({ id: restored.entries[0].id, version: form.version })
})

test('остановка на ночь учитывает более раннюю границу помодоро или отбоя', () => {
  const now = Date.parse('2026-03-05T22:00Z')
  for (const [repeats, duration] of [
    [1, 50],
    [3, 60],
  ]) {
    const data = schema.parse({
      entries: [],
      timeZone: 'UTC',
      autoEnd: '23:00',
      days: [
        { date: '2026-03-05', woke: '2026-03-05T08:30', end: '', bed: '', asleep: '', zone: 'UTC' },
      ],
    })
    switchTimer(data, addTimerTask(data, { ...item, pomodoro: { ...plan, repeats } }), now)
    autoEndDay(data, now + 300 * minute)
    expect(data.entries[0].duration).toBe(duration)
    expect(data.days[0].end).toBe('2026-03-05T23:00')
    if (repeats === 1) {
      expect(data.pausedTimers).toHaveLength(0)
    } else {
      const restored = validate(data)
      const next = now + 12 * 60 * minute
      switchTimer(restored, item, next)
      expect(restored.timer).toBeUndefined()
      restored.days.push({ ...testDay, date: '2026-03-06', woke: '2026-03-06T09:30' })
      switchTimer(restored, item, next)
      expect(currentStep(restored.timer!, next)).toMatchObject({
        round: 2,
        number: 1,
        elapsedMs: 10 * minute,
      })
      syncPomodoro(restored, next + 95 * minute)
      expect(restored.entries.map((e) => e.duration)).toEqual([60, 90])
      expect(restored.timer).toBeUndefined()
    }
  }
})
