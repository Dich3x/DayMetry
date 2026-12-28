import { expect, test } from 'vitest'
import { latest, measurements } from './survey'
import { schema, validate } from './schema'
import { addPreset, presets } from './presets'

test('готовые наборы создают только выбранные поля без замеров и назначений', () => {
  const data = schema.parse({ entries: [] })
  expect(measurements(data)).toEqual([])
  for (const preset of presets) {
    addPreset(data, preset)
    const saved = data.templates.at(-1)!
    expect(saved.presetId).toBe(preset.id)
    expect(saved.fields[0]).not.toBe(preset.fields[0])
    expect(new Set(saved.fields.map((f) => f.name)).size).toBe(preset.fields.length)
  }
  expect(latest(data.templates)).toHaveLength(presets.length)
  expect(new Set(data.templates.map((t) => t.version)).size).toBe(presets.length)
  expect(data).toMatchObject({ observations: [], entries: [], catalog: [], signals: {}, days: [] })
  expect(validate(JSON.parse(JSON.stringify(data)))).toEqual(data)
})

test('добавление сохраняет одноимённый набор, а повторный выбор после переименования не создаёт дубликат', () => {
  const preset = presets[0]
  const existing = {
    id: 'my-set',
    version: 'v1',
    name: preset.name.toUpperCase(),
    date: 1,
    comment: '',
    fields: preset.fields,
  }
  const data = schema.parse({ entries: [], templates: [existing] })
  addPreset(data, preset)
  addPreset(data, preset)
  expect(data.templates).toHaveLength(2)
  expect(data.templates[0]).toEqual(existing)
  const copy = data.templates[1]
  expect(copy.name).toBe(preset.name + ' (2)')
  data.templates.push({ ...copy, name: 'Мой опрос', version: 'v2', parent: copy.version })
  const restored = validate(JSON.parse(JSON.stringify(data)))
  addPreset(restored, preset)
  expect(restored.templates).toEqual(data.templates)
})
