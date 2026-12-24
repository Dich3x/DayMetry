import { appearance } from '@/shared/lib/appearance'
import { z } from 'zod'
import { metrics } from './activities'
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
const prompts = [
  ['Чувствуешь бодрость?', 'Хочется снова лечь спать?', 'Есть силы на привычные дела?'],
  ['Есть желание начать работу?', 'Хочется отложить дела?'],
  ['Легко удерживать внимание?', 'Мысли часто отвлекают?'],
  ['Сегодня что-то радует?', 'Чувствуешь раздражение?'],
  ['Комфортно двигаться?', 'Что-то болит?'],
]
const base = metrics.map((m, i) =>
  field.parse({
    name: m.label,
    kind: 'Тест',
    questions: prompts[i].map((text, j) => ({
      text,
      options: ['Да', 'Отчасти', 'Нет'].map((label, k) => ({
        label,
        score: (j === 1 ? [-2, -1, 0] : [3, 1, 0])[k],
      })),
    })),
  }),
)
export function makeField(name: string, kind: Field['kind'] = 'Шкала') {
  return field.parse({ name, kind })
}
const health = [
  makeField('Состояние здоровья', 'Текст'),
  makeField('Симптомы', 'Текст'),
  makeField('Локализация боли', 'Текст'),
  makeField('Выраженность симптомов'),
]
const standard = [
  ['state', 'Состояние', []],
  ['morning', 'Утро', [makeField('Качество сна'), makeField('Вес, кг', 'Число'), ...health]],
  ['evening', 'Вечер', health],
  [
    'work',
    'Работа и учёба',
    [
      makeField('Формат работы', 'Текст'),
      makeField('Качество'),
      makeField('Сложность'),
      makeField('Отвлечения', 'Текст'),
      makeField('Удовольствие'),
      makeField('Выполнено', 'Да / нет'),
    ],
  ],
  [
    'sport',
    'Тренировка',
    [
      makeField('Темп'),
      makeField('Интервал, мин', 'Длительность'),
      makeField('Сложность'),
      makeField('Выполнено', 'Да / нет'),
    ],
  ],
  ['rest', 'Отдых', [makeField('Удовольствие'), makeField('Заметка', 'Текст')]],
  [
    'leet',
    'LeetCode',
    [
      makeField('Номер', 'Число'),
      makeField('Название', 'Текст'),
      makeField('Подсказки', 'Число'),
      makeField('Понимание'),
      makeField('Сложность'),
    ],
  ],
] as const
export const defaults: Template[] = standard.map(([id, name, fields]) => ({
  id,
  name,
  fields: [...base, ...fields],
  date: 0,
  version: id,
  comment: 'Исходная версия',
}))
export function latest(templates: Template[]) {
  return Array.from(new Map(templates.map((t) => [t.id, t])).values())
}
