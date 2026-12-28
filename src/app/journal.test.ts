import { expect, test } from 'vitest'
import {
  distribution,
  duration,
  hhmm,
  type Entry,
  overlaps,
  measurements,
  makeField,
  schema,
  type Activity,
  score,
  sleepMinutes,
  elapsed,
  togglePause,
  begin,
  task,
  activityFor,
  bounds,
  clip,
  lanes,
  type Journal,
  occurs,
  type Plan,
} from '@/entities/journal'
import { recommendations } from '@/features/recommendations'
import { bars, periodBounds, total } from '@/pages/analytics'
import { checkRelations, planning } from '@/features/sync'

const activities: Activity[] = ['Алгебра', 'Прогулка', 'Код', 'Зарядка', 'Чтение', 'Перерыв'].map(
  (title, i) => ({
    title,
    subject: '',
    minutes: i === 1 ? 20 : 45,
    icon: 'Sun',
    rest: i === 1 || i === 5,
    group: ['study', 'rest', 'work', 'sport', 'study', 'rest'][i],
  }),
)
function addTasks(data: Journal) {
  data.tasks = data.catalog.map((a) =>
    task.parse({
      id: a.title,
      title: a.title,
      activity: a.title,
      minutes: a.minutes,
      minMinutes: a.minMinutes,
      project: '',
      parent: '',
      code: '',
      status: 'В планах',
      importance: 'P1',
      rank: 1,
      due: '',
      horizon: '',
      mode: 'S',
      area: '',
      kind: '',
      assignee: '',
      energy: a.rest ? 1 : 5,
      focus: 5,
      dependencies: [],
    }),
  )
}
const initialEntries: Entry[] = [
  { id: 'a', activity: activities[2], start: 625, duration: 90 },
  { id: 'b', activity: activities[5], start: 610, duration: 15 },
  { id: 'c', activity: activities[4], start: 540, duration: 60 },
  { id: 'd', activity: activities[1], start: 510, duration: 30 },
  { id: 'e', activity: activities[3], start: 465, duration: 30 },
]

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
test('нормализация учитывает отрицательные баллы', () => {
  const qs = [
    [3, 1, 0],
    [-2, -1, 0],
    [3, 1, 0],
  ].map((scores) => ({
    text: 'Оценка',
    options: scores.map((score) => ({ label: String(score), score })),
  }))
  expect(score(qs, [0, 1, 1])).toBe(6.3)
  expect(score(qs, [2, 0, 2])).toBe(0)
  expect(score(qs, [0, 2, 0])).toBe(10)
})
test('сон с засыпанием после полуночи', () => {
  expect(sleepMinutes('2026-02-02T00:10', '2026-02-02T07:40')).toBe(450)
})
test('паузы исключаются, отсчёт после цели продолжается', () => {
  const data = schema.parse({
    entries: [],
    catalog: activities,
    days: [{ date: '1970-01-01', woke: '1970-01-01T00:00', zone: 'UTC', bed: '', asleep: '', end: '' }],
  })
  addTasks(data)
  begin(data, activityFor(data, data.tasks[0]), 0)
  const t = data.timer!
  togglePause(data, 1000)
  expect(elapsed(t, 6000)).toBe(1000)
  togglePause(data, 6000)
  expect(elapsed(t, 3600000)).toBe(3595000)
})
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
test('ограничение времени и усталость меняют рекомендации', () => {
  const data = schema.parse({
    catalog: activities.slice(0, 3),
    entries: [],
    available: 20,
    templates: [
      { id: 't', version: 'v', name: 'Опрос', date: 1, comment: '', fields: [makeField('Силы')] },
    ],
    observations: [
      {
        id: 'o',
        version: 'v',
        at: 1,
        event: 'Опрос',
        method: 'Быстро',
        answers: {},
        results: { Силы: 2 },
      },
    ],
  })
  data.signals.energy = measurements(data)[0].key
  addTasks(data)
  expect(recommendations(data, new Date())[0].task.title).toBe('Прогулка')
})
test('подбор по свободному времени учитывает минимум и пропускает занятия без времени', () => {
  const data = schema.parse({
    entries: [],
    available: 20,
    catalog: [
      { ...activities[0], minutes: 45 },
      { ...activities[2], minutes: null },
      { ...activities[4], minMinutes: 15, minutes: 45 },
    ],
  })
  addTasks(data)
  expect(recommendations(data, new Date()).map((a) => a.task.title)).toEqual([
    'Чтение',
    'Код',
    'Алгебра',
  ])
})
test('диапазон обрезает начало и конец занятий', () => {
  const [a, b] = periodBounds('2024-02-29', 'День')
  const rows = initialEntries.map((e) => ({ ...e, date: '2024-02-29' }))
  expect(total(clip(rows, a + 9.5 * 3600000, a + 10.25 * 3600000))).toBe(35)
  expect(bars(rows, a, b).reduce((s, x) => s + x.minutes, 0)).toBe(225)
})
test('обмен с Notion не содержит личных записей и отклоняет дубликаты', () => {
  const data = { tasks: [], projects: [], entries: initialEntries } as unknown as Journal
  expect(planning(data)).toEqual({ tasks: [], projects: [] })
  const p = { id: 'a', name: 'A', activity: '', goal: '', state: 'Активен', from: '', until: '' }
  expect(() => checkRelations({ projects: [p, p], tasks: [] })).toThrow()
})
test('перенос одного повтора не отменяет серию', () => {
  const plan = { date: '2026-03-01', repeat: 'Каждую неделю', skip: ['2026-03-08'] } as Plan
  expect(occurs(plan, '2026-03-08')).toBe(false)
  expect(occurs(plan, '2026-03-15')).toBe(true)
})

test('рекомендации сохраняют все доступные задачи, включая шестую, и исключают родителей', () => {
  const data = schema.parse({ entries: [], catalog: activities })
  addTasks(data)
  data.tasks[5].importance = 'P0'
  const ranked = recommendations(data, new Date())
  expect(ranked).toHaveLength(6)
  expect(ranked[0].task.id).toBe(data.tasks[5].id)
  data.tasks[0].parent = data.tasks[5].id
  data.tasks[0].hidden = true
  const remaining = recommendations(data, new Date())
  expect(remaining.map((r) => r.task.id)).toEqual(data.tasks.slice(1, 5).map((t) => t.id))
})
