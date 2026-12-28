import { test, expect } from 'vitest'
import { applyPatches, differences, replay, revision, type Revision, type State } from './revisions'

test('изменения восстанавливают вложенные данные без копии неизменённых блоков', () => {
  const a = {
    list: [
      { id: 'one', text: 'длинный текст' },
      { id: 'two', name: 'A' },
    ],
    flag: true,
  }
  const b = {
    list: [{ id: 'one', text: 'длинный текст' }, { id: 'two', name: 'B' }, { id: 'three' }],
    timer: null,
  }
  const changes = differences(a, b)
  expect(JSON.stringify(changes)).not.toContain('длинный текст')
  expect(applyPatches(structuredClone(a), changes)).toEqual(b)
  expect(applyPatches(structuredClone(b), differences(b, a))).toEqual(a)
})
test('чтение от ближайшего полного снимка, срез по номеру, независимость веток', () => {
  let prior: State = {}
  const rows: Revision[] = []
  for (let i = 0; i < 121; i++) {
    const next = { a: [{ name: String(i) }, ...Array(i % 4).fill(1)] }
    rows.push({
      seq: i + 1,
      branch: 'journal',
      at: i,
      batch: String(i),
      title: 'Версия',
      description: '',
      snapshot: i % 50 === 0 ? next : undefined,
      changes: differences(prior, next),
    })
    expect(replay(rows.slice(-50), 'journal')).toEqual(next)
    prior = next
  }
  expect(replay(rows, 'journal', 51)).toEqual(rows[50].snapshot)
  expect(replay(rows, 'configuration')).toBeUndefined()
})
test('проверяет пути при импорте и не позволяет менять прототипы', () => {
  expect(() => applyPatches({}, [{ op: 'add', path: ['__proto__', 'bad'], value: true }])).toThrow()
  expect(() => applyPatches({ list: [] }, [{ op: 'change', path: ['list', 3], value: 2 }])).toThrow()
  expect(revision.safeParse({}).success).toBe(false)
})
