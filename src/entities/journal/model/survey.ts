import { appearance } from '@/shared/lib/appearance'
import { z } from 'zod'
import type { Activity, Journal } from './schema'
import { liveActivities } from './activities'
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
  exercise: z.enum(['readiness', 'distractions', 'volume', 'pace', 'plan']).optional(),
  questions: z.array(question).default([]),
  options: z.array(z.string()).default([]),
  unit: z.string().default(''),
})
export const template = z.object({
  archived: z.boolean().optional(),
  presetId: z.string().optional(),
  presetRevision: z.number().optional(),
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
  method: z.enum(['Тест', 'Короткий', 'Быстро', 'Пропуск']),
  answers: z.record(z.string(), z.string()),
  results: z.record(z.string(), z.union([z.number(), z.string()])),
  session: z.string().optional(),
  taskId: z.string().optional(),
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
export function latest(templates: Template[], includeArchived = false) {
  const versions = new Map(templates.map((t) => [t.id, t]))
  return Array.from(versions.values()).filter((t) => includeArchived || !t.archived)
}

function metricKey(form: Template, field: Field) {
  return JSON.stringify([form.id, field.name, field.kind, field.unit])
}

function cleanSignals(data: Journal) {
  const keys = new Set(
    latest(data.templates).flatMap((t) =>
      t.fields.filter((f) => f.kind === 'Шкала' || f.kind === 'Тест').map((f) => metricKey(t, f)),
    ),
  )
  for (const role of ['energy', 'focus', 'motivation'] as const) {
    const key = data.signals[role]
    if (key && !keys.has(key)) delete data.signals[role]
  }
}

export function publishTemplate(data: Journal, next: Template) {
  const previous = data.templates.findLast((t) => t.id === next.id)
  if (previous?.archived || previous?.version !== next.parent) throw Error('Набор изменён или удалён.')
  data.templates.push(next)
  cleanSignals(data)
}

// The first assignment remains readable by clients and backups with a single survey.
export function templateIds(a: Activity) {
  return [...new Set([a.template ?? '', ...(a.extraTemplates ?? [])].filter(Boolean))]
}

export function assignedForms(forms: Template[], a: Activity) {
  const byId = new Map(latest(forms).map((t) => [t.id, t]))
  return templateIds(a).flatMap((id) => byId.get(id) ?? [])
}

export function removeTemplate(data: Journal, id: string) {
  const current = data.templates.findLast((t) => t.id === id)
  if (!current) return
  // Only the catalog marker changes. Past answers, including a pending survey, use the original fields.
  current.archived = true
  for (const a of liveActivities(data)) {
    const ids = templateIds(a)
    if (!ids.includes(id)) continue
    const [first, ...others] = ids.filter((x) => x !== id)
    if (first) a.template = first
    else delete a.template
    if (others.length) a.extraTemplates = others
    else delete a.extraTemplates
  }
  cleanSignals(data)
}

// A field belongs to its template across revisions. Equal labels in other forms are independent.
export function measurements(data: Journal, observations = data.observations, includeArchived = false) {
  const versions = new Map(data.templates.map((t) => [t.version, t]))
  return latest(data.templates, includeArchived).flatMap((form) => {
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
        key: metricKey(form, field),
        form,
        field,
        scaled,
        samples,
      }
    })
  })
}
export type Measurement = ReturnType<typeof measurements>[number]
