import { expect, test } from 'vitest'
import { schema } from './schema'
import { initialEntries, matchesGroups, distribution } from './activities'
import { removeSession } from './history'
import { progress } from './plans'

test('старая запись без дополнительных групп доступна и учитывается один раз', () => {
  const data = schema.parse({ entries: initialEntries.slice(0, 1), values: [7, null, null, null, null] })
  const entry = data.entries[0]
  expect(matchesGroups(entry.activity, ['work'])).toBe(true)
  entry.activity.extraGroups = [{ id: 'study', name: 'Учёба' }]
  entry.date = '2026-03-05'
  expect(matchesGroups(entry.activity, ['study'])).toBe(true)
  expect(distribution([entry]).map((g) => g.minutes)).toEqual([90])
  expect(
    progress(
      data,
      { id: 'goal', target: 'study', period: 'День', unit: 'мин', amount: 30, limit: 'Минимум' },
      entry.date,
    ),
  ).toBe(90)
})
test('удаление сохраняет независимый опрос и восстанавливает оценку ноль', () => {
  const data = schema.parse({ entries: initialEntries, values: [7, null, null, null, null] })
  const common = { at: 1, event: 'Тест', version: 'state', method: 'Быстро' as const, answers: {} }
  data.observations.push(
    { ...common, id: '1', results: { Энергия: 0 } },
    { ...common, id: '2', session: 'a', results: { Энергия: 7 } },
  )
  removeSession(data, 'a')
  expect(data.entries).toHaveLength(4)
  expect(data.observations.map((o) => o.id)).toEqual(['1'])
  expect(data.values[0]).toBe(0)
})
