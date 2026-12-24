import { expect, test } from 'vitest'
import { distribution, duration, hhmm, initialEntries, overlaps } from './demo'

test('сумма по группам соответствует ленте', () => {
  expect(distribution(initialEntries).map((g) => g.minutes)).toEqual([90, 60, 45, 30])
  expect(distribution([])).toEqual([])
})
test('длительность и переход через полночь', () => {
  expect(duration(60)).toBe('1 ч')
  expect(duration(90)).toBe('1 ч 30 мин')
  expect(hhmm(1445)).toBe('00:05')
})
test('редактирование и соседние записи не создают пересечений', () => {
  const first = initialEntries[0]
  expect(overlaps(initialEntries, first)).toBe(false)
  expect(overlaps(initialEntries, { ...first, start: first.start - 1 })).toBe(true)
})
import { defaults, score } from './survey'
test('нормализация учитывает отрицательные баллы', () => {
  const qs = defaults[0].fields[0].questions
  expect(score(qs, [0, 1, 1])).toBe(6.3)
  expect(score(qs, [2, 0, 2])).toBe(0)
  expect(score(qs, [0, 2, 0])).toBe(10)
})
import { sleepMinutes } from './day'
test('сон с засыпанием после полуночи', () => {
  expect(sleepMinutes('2026-02-02T00:10', '2026-02-02T07:40')).toBe(450)
})
import { elapsed, pauseTimer, type Timer } from './timer'
test('паузы исключаются, отсчёт после цели продолжается', () => {
  const t: Timer = { activity: initialEntries[0].activity, notified: false, intervals: [[0, null]] }
  pauseTimer(t, 1000)
  expect(elapsed(t, 6000)).toBe(1000)
  pauseTimer(t, 6000)
  expect(elapsed(t, 3600000)).toBe(3595000)
})
import { bounds, clip, lanes } from './plans'
test('неделя начинается в понедельник, февраль учитывает високосный год', () => {
  expect(bounds('2024-02-29', 'Неделя')).toEqual(['2024-02-26', '2024-03-03'])
  expect(bounds('2024-02-12', 'Месяц')).toEqual(['2024-02-01', '2024-02-29'])
})
test('шкала разделяет пересечения и сохраняет паузы', () => {
  expect(
    lanes([
      { start: 300, end: 380 },
      { start: 345, end: 400 },
    ]).count,
  ).toBe(2)
  expect(
    clip(
      [
        {
          ...initialEntries[0],
          intervals: [
            [0, 120000],
            [240000, 360000],
          ],
        },
      ],
      60000,
      300000,
    )[0].duration,
  ).toBe(2)
})
import { recommendations } from './recommend'
import { activities } from './demo'
import type { Journal } from './db'
test('ограничение времени и усталость меняют рекомендации', () => {
  const data = {
    tasks: [],
    goals: [],
    plans: [],
    values: [2, 3, 2],
    catalog: activities.slice(0, 3),
    weights: Array(10).fill(1),
    entries: [],
    available: 20,
  } as unknown as Journal
  expect(recommendations(data, new Date())[0].title).toBe('Прогулка')
})
import { bars, periodBounds, total } from './analysis'
test('диапазон обрезает начало и конец занятий', () => {
  const [a, b] = periodBounds('2024-02-29', 'День')
  const rows = initialEntries.map((e) => ({ ...e, date: '2024-02-29' }))
  expect(total(clip(rows, a + 9.5 * 3600000, a + 10.25 * 3600000))).toBe(35)
  expect(bars(rows, a, b).reduce((s, x) => s + x.minutes, 0)).toBe(225)
})
import { checkRelations, planning } from './notion'
test('обмен с Notion не содержит личных записей и отклоняет дубликаты', () => {
  const data = { tasks: [], projects: [], entries: initialEntries } as unknown as Journal
  expect(planning(data)).toEqual({ tasks: [], projects: [] })
  const p = { id: 'a', name: 'A', activity: '', goal: '', state: 'Активен', from: '', until: '' }
  expect(() => checkRelations({ projects: [p, p], tasks: [] })).toThrow()
})
import { occurs, type Plan } from './plans'
test('перенос одного повтора не отменяет серию', () => {
  const plan = { date: '2026-03-01', repeat: 'Каждую неделю', skip: ['2026-03-08'] } as Plan
  expect(occurs(plan, '2026-03-08')).toBe(false)
  expect(occurs(plan, '2026-03-15')).toBe(true)
})
