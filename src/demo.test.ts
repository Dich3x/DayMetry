import { expect, test } from 'vitest'
import { distribution, duration, hhmm, initialEntries, overlaps } from './demo'

test('сумма по группам соответствует ленте', () => {
  expect(distribution(initialEntries).map(g => g.minutes)).toEqual([90, 60, 45, 30])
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
