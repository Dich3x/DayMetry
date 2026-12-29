import { test, expect } from 'vitest'
import { numericScore, planScore, readinessScore, readinessTasks } from './exercises'
import { presets, addPreset, upgradePreset } from './presets'
import { latest, score, removeTemplate, assignedForms, makeField } from './survey'
import { schema, validate } from './schema'
import { mergeConfig } from './transfer'
import { ask, advanceSurvey } from './timer'

test('все шаблоны содержат тесты, ответы дают оценки от нуля до десяти', () => {
  for (const preset of presets) {
    const tests = preset.fields.filter((f) => f.kind === 'Тест')
    expect(tests.length).toBeGreaterThan(0)
    for (const f of tests) {
      if (f.exercise) continue
      expect(
        score(
          f.questions,
          f.questions.map(() => 0),
        ),
      ).toBe(0)
      expect(
        score(
          f.questions,
          f.questions.map((q) => q.options.length - 1),
        ),
      ).toBe(10)
    }
  }
})
test('числа учитывают границы интервалов, пустые значения и выполнение сверх плана', () => {
  expect(numericScore('distractions', ['60', '4', '9'])).toBe(5)
  expect(numericScore('distractions', ['30', '2', '4.5'])).toBe(5)
  expect(numericScore('distractions', ['60', '0', '0'])).toBe(0)
  expect(numericScore('distractions', ['60', '10', '19'])).toBe(10)
  expect(numericScore('distractions', ['60', '', '9'])).toBeUndefined()
  expect(numericScore('distractions', ['30', '1', '31'])).toBeUndefined()
  expect(numericScore('volume', ['30', '24'])).toBe(8)
  expect(numericScore('volume', ['30', '60'])).toBe(10)
  expect(numericScore('volume', ['0', '1'])).toBeUndefined()
  expect([105, 90, 115, 80, 130, 131].map((n) => numericScore('pace', ['100', String(n)]))).toEqual(
    [10, 8, 6, 4, 2, 0],
  )
  const rows = [3, 3, 2, 1, 1].map((weight, i) => ({
    name: '',
    weight,
    percent: ['100', '50', '100', '100', '0'][i],
  }))
  expect(planScore(rows)).toBe(7.5)
  rows[4].percent = ''
  expect(planScore(rows)).toBeUndefined()
})
test('готовность измеряет четыре последовательности и два блока по три задания', () => {
  const t = readinessTasks()
  expect(t.memory.map((s) => s.length)).toEqual([3, 4, 5, 6])
  expect(t.expected.slice(0, 4)).toEqual(t.memory.map((s) => [...s].reverse().join('')))
  expect(t.expected.slice(7)).toEqual(
    t.rows.map((s) => String(s.split(String(t.target)).length - 1)),
  )
  expect(readinessScore({ ...t, responses: t.expected })).toBe(10)
  expect(readinessScore({ ...t, responses: Array(10).fill('') })).toBe(0)
})
test('обновление сохраняет ID, личное название и старую версию, не заменяет более свежую правку', () => {
  const d = schema.parse({ entries: [] })
  addPreset(d, presets[0])
  const old = d.templates[0]
  delete old.presetRevision
  old.name = 'Мой набор'
  old.fields = [makeField('Энергия')]
  upgradePreset(d, presets[0], old)
  expect(latest(d.templates)[0]).toMatchObject({
    name: old.name,
    id: old.id,
    parent: old.version,
    presetRevision: 2,
  })
  expect(old.fields[0].kind).toBe('Шкала')
  expect(() => upgradePreset(d, presets[0], old)).toThrow()
})
test('порядок назначений переживает выборочный импорт, снятие набора не меняет очередь и снимок', () => {
  const d = schema.parse({
    entries: [],
    catalog: [{ title: 'Йога', subject: '', group: '', icon: 'Sun', minutes: null }],
  })
  for (const preset of presets.slice(0, 3)) addPreset(d, preset)
  const [first, second] = d.templates
  const a = d.catalog[0]
  a.template = second.id
  a.extraTemplates = [first.id, second.id]
  const imported = mergeConfig(schema.parse({ entries: [] }), d, new Set(['activity:Йога'])).data
  expect(imported.templates).toHaveLength(2)
  expect(assignedForms(imported.templates, imported.catalog[0]).map((t) => t.name)).toEqual([
    second.name,
    first.name,
  ])
  d.entries.push({
    id: 's',
    date: '2026-01-02',
    duration: 20,
    start: 1,
    activity: structuredClone(a),
  })
  ask(d, 's', a)
  removeTemplate(d, second.id)
  expect(a.template).toBe(first.id)
  expect(a.extraTemplates).toBeUndefined()
  const restored = validate(JSON.parse(JSON.stringify(d)))
  expect(restored.entries[0].activity.template).toBe(second.id)
  expect(restored.pending?.version).toBe(second.version)
  advanceSurvey(restored, 10)
  expect(restored.pending?.version).toBe(first.version)
  advanceSurvey(restored, 10)
  expect(restored.pending).toBeUndefined()
})
