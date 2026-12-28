import { expect, test } from 'vitest'
import { repeatDates, taskRepeat, type AutoRepeat, type Frequency } from './recurrence'
import { completionConflict } from './requiredTasks'
import { validate } from './schema'
import { createDueRepeats, createManualRepeat, repeatsDue, repeatBlock } from './taskRepeats'
import { draftTaskCopy, removeTask } from './tasks'

function rule(frequency: Frequency = { kind: 'daily' }, from = '2026-06-01', limit = 3): AutoRepeat {
  return { mode: 'auto', frequency, from, limit, created: 0 }
}

const source = {
  id: 'a',
  title: 'Отчёт',
  code: 'A',
  project: 'p',
  activity: '',
  parent: '',
  status: 'Готово',
  importance: 'P1',
  rank: 2,
  due: '2026-05-30',
  horizon: '',
  mode: 'S',
  area: '',
  kind: '',
  assignee: '',
  energy: 5,
  focus: 5,
  minutes: 45,
  minMinutes: 15,
  dependencies: [],
  pomodoro: { repeats: 2, steps: [{ title: 'Проверка', minutes: 5, subtaskId: 'b' }] },
}

function journal() {
  return validate({
    entries: [],
    timeZone: 'Europe/Moscow',
    projects: [
      { id: 'p', name: 'Проект', goal: '', activity: '', state: 'Активен', from: '', until: '' },
    ],
    tasks: [
      { ...source, repeat: rule() },
      { ...source, id: 'b', title: 'Проверка', parent: 'a', rank: 5, code: 'B', pomodoro: undefined },
    ],
  })
}

test('старые задачи одноразовые, у ручного режима нет расписания и лимита', () => {
  const d = journal()
  expect(d.tasks[1].repeat).toBeUndefined()
  expect(taskRepeat.parse({ ...rule(), mode: 'manual' })).toEqual({ mode: 'manual', created: 0 })
  for (const invalid of [
    { ...rule(), limit: 0 },
    { ...rule(), created: 4 },
    { ...rule(), from: '2026-02-29' },
    rule({ kind: 'weekdays', days: [] }),
    rule({ kind: 'weekdays', days: [1, 1] }),
    rule({ kind: 'weekly', times: 0 }),
    rule({ kind: 'monthly', times: 1.5 }),
  ])
    expect(taskRepeat.safeParse(invalid).success).toBe(false)
})

test('выбранные дни и частота отсчитываются по календарным неделям с понедельника', () => {
  const days = rule({ kind: 'weekdays', days: [1, 5, 7] }, '2026-06-02')
  expect([...repeatDates(days)]).toEqual(['2026-06-05', '2026-06-07', '2026-06-08'])
  const weekly = rule({ kind: 'weekly', times: 3 }, '2026-06-02', 5)
  expect([...repeatDates(weekly)]).toEqual([
    '2026-06-03',
    '2026-06-05',
    '2026-06-08',
    '2026-06-10',
    '2026-06-12',
  ])
  expect([...repeatDates(weekly, '2026-06-04')]).toEqual(['2026-06-03'])
})

test('месячные повторы учитывают длину месяца, включая високосный февраль', () => {
  const twice = rule({ kind: 'monthly', times: 2 }, '2028-01-31', 4)
  expect([...repeatDates(twice)]).toEqual(['2028-02-01', '2028-02-15', '2028-03-01', '2028-03-16'])
  const dates = [...repeatDates(rule({ kind: 'monthly', times: 31 }, '2027-02-01', 35), '2027-02-28')]
  expect(dates).toHaveLength(31)
  expect(new Set(dates).size).toBe(28)
})

test('несколько повторов за день имеют разные имена и позиции и создаются один раз', () => {
  const d = journal()
  d.tasks[0].repeat = rule({ kind: 'weekly', times: 14 })
  const start = Date.parse('2026-06-01T04:00Z')
  createDueRepeats(d, start)
  createDueRepeats(d, start)
  expect(d.tasks.slice(2).map((t) => t.title)).toEqual(['Отчёт · 01.06.2026', 'Отчёт · 01.06.2026 (2)'])
  createDueRepeats(d, start + 86400000)
  expect(d.tasks.slice(2).map((t) => t.rank)).toEqual([6, 7, 8])
  expect(d.tasks[0].repeat.created).toBe(3)
})

test('в полночь расписания и после перерыва создаются только недостающие повторы без каскада', () => {
  const d = journal()
  const midnight = Date.parse('2026-05-31T21:00Z')
  expect(repeatsDue(d, '2026-05-31')).toBe(false)
  createDueRepeats(d, midnight - 1)
  expect(d.tasks).toHaveLength(2)
  expect(repeatsDue(d, '2026-06-01')).toBe(true)
  createDueRepeats(d, midnight)
  expect(d.tasks[2]).toMatchObject({
    title: 'Отчёт · 01.06.2026',
    status: 'В планах',
    code: '',
    due: '2026-06-01',
    project: 'p',
    rank: 6,
    minMinutes: 15,
    minutes: 45,
  })
  expect(d.tasks[2].pomodoro?.steps).toEqual([{ title: 'Проверка', minutes: 5 }])
  expect(d.tasks[2].repeat).toBeUndefined()
  expect(d.tasks[0].status).toBe('Готово')
  expect(draftTaskCopy(d.tasks, d.tasks[0]).repeat).toBeUndefined()
  expect(repeatsDue(d, '2026-06-01')).toBe(false)
  removeTask(d, d.tasks[2].id)
  const restored = validate(JSON.parse(JSON.stringify(d)))
  const later = Date.parse('2026-06-15T12:00Z')
  createDueRepeats(restored, later)
  createDueRepeats(restored, later)
  expect(restored.tasks.slice(2).map((t) => t.due)).toEqual(['2026-06-02', '2026-06-03'])
  expect(restored.tasks[0].repeat).toMatchObject({ created: 3, from: '2026-06-04' })
  expect(new Set(restored.tasks.map((t) => t.id)).size).toBe(4)
  expect(repeatsDue(restored, '2026-07-01')).toBe(false)
  expect(restored.days).toEqual([])
  expect(restored.entries).toEqual([])
})

test('ручной повтор проверяет версию, не затрагивает оригинал и не размножается при входе', () => {
  const d = journal()
  const now = Date.parse('2026-07-01T12:00Z')
  d.tasks[0].repeat = { mode: 'manual', created: 0 }
  const before = structuredClone(d.tasks[0])
  expect(createManualRepeat(d, before, now)).toBeUndefined()
  expect(createManualRepeat(d, before, now)).toContain('изменилась')
  expect(createManualRepeat(d, d.tasks[0], now)).toBeUndefined()
  createDueRepeats(d, now)
  expect(d.tasks[0]).toEqual({ ...before, repeat: { mode: 'manual', created: 2 } })
  expect(d.tasks.slice(2).map((t) => t.title)).toEqual(['Отчёт · повтор 1', 'Отчёт · повтор 2'])
  expect(d.tasks.slice(2).every((t) => !t.repeat && t.status === 'В планах')).toBe(true)
  removeTask(d, 'a')
  expect(validate(d).tasks).toHaveLength(3)
})

test('завершённый родитель или проект не открываются автоматически, лимит сохраняется', () => {
  const d = journal()
  const now = Date.parse('2026-06-01T09:00Z')
  delete d.tasks[0].repeat
  const child = d.tasks[1]
  child.project = ''
  child.repeat = rule()
  expect(repeatBlock(d, child)).toContain('Отчёт')
  createDueRepeats(d, now)
  expect(child.repeat.created).toBe(0)
  d.tasks[0].status = 'В работе'
  expect(repeatBlock(d, child)).toContain('помодоро')
  createDueRepeats(d, now)
  expect(child.repeat.created).toBe(0)
  delete d.tasks[0].pomodoro
  for (const state of ['Пауза', 'Завершён'] as const) {
    d.projects[0].state = state
    expect(repeatsDue(d, '2026-06-01')).toBe(false)
    createDueRepeats(d, now)
    expect(d.projects[0].state).toBe(state)
    expect(d.tasks).toHaveLength(2)
  }
  d.projects[0].state = 'Активен'
  const before = structuredClone(d)
  createDueRepeats(d, now)
  expect(completionConflict(before, d)).toBeUndefined()
  expect(d.tasks[2]).toMatchObject({ parent: 'a', requirement: 'Обязательная' })
})
