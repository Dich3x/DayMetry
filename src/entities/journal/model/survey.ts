import { appearance } from '@/shared/lib/appearance'
import { z } from 'zod'
import type { Journal } from './schema'
export const kinds = [
  'Тест',
  'Шкала',
  'Число',
  'Да / нет',
  'Время',
  'Длительность',
  'Один вариант',
  'Несколько вариантов',
  'Текст',
  'Вычисление',
] as const
const option = z.object({ label: z.string().min(1), score: z.number() })
const question = z.object({ text: z.string().min(1), options: z.array(option).min(2) })
export const field = z.object({
  ...appearance,
  name: z.string().min(1),
  kind: z.enum(kinds),
  questions: z.array(question).default([]),
  options: z.array(z.string()).default([]),
  unit: z.string().default(''),
})
export const template = z.object({
  presetId: z.string().optional(),
  ...appearance,
  id: z.string(),
  name: z.string().min(1),
  version: z.string(),
  parent: z.string().optional(),
  date: z.number(),
  comment: z.string(),
  fields: z.array(field).min(1),
})
export type Field = z.infer<typeof field>
export type Template = z.infer<typeof template>
export const observation = z.object({
  id: z.string(),
  at: z.number(),
  event: z.string(),
  version: z.string(),
  method: z.enum(['Тест', 'Быстро', 'Пропуск']),
  answers: z.record(z.string(), z.string()),
  results: z.record(z.string(), z.union([z.number(), z.string()])),
  session: z.string().optional(),
})
export type Observation = z.infer<typeof observation>
export function score(qs: Field['questions'], indices: number[]) {
  let low = 0,
    high = 0,
    raw = 0
  for (const [i, q] of qs.entries()) {
    const scores = q.options.map((o) => o.score)
    low += Math.min(...scores)
    high += Math.max(...scores)
    raw += scores[indices[i]]
  }
  if (high === low || !Number.isFinite(raw)) throw Error('Проверьте баллы и ответы')
  return Math.round((100 * (raw - low)) / (high - low)) / 10
}
export function makeField(name: string, kind: Field['kind'] = 'Шкала') {
  return field.parse({ name, kind })
}
export function latest(templates: Template[]) {
  return Array.from(new Map(templates.map((t) => [t.id, t])).values())
}

// A field belongs to its template across revisions. Equal labels in other forms are independent.
export function measurements(data: Journal, observations = data.observations) {
  const versions = new Map(data.templates.map((t) => [t.version, t]))
  return latest(data.templates).flatMap((form) => {
    const history = observations.filter((o) => versions.get(o.version)?.id === form.id)
    return form.fields.map((field) => {
      const scaled = field.kind === 'Шкала' || field.kind === 'Тест'
      const samples = history.flatMap((o) => {
        const previous = versions.get(o.version)?.fields.find((f) => f.name === field.name)
        const value = o.results[field.name]
        return previous?.kind === field.kind && previous.unit === field.unit && value !== undefined
          ? [{ id: o.id, value, at: o.at, session: o.session, event: o.event }]
          : []
      })
      return {
        key: JSON.stringify([form.id, field.name, field.kind, field.unit]),
        form,
        field,
        scaled,
        samples,
      }
    })
  })
}
export type Measurement = ReturnType<typeof measurements>[number]
