import { test, expect } from 'vitest'
import { configuration, journalPart, joinBranches, resumeSnapshot } from './branches'
import { validate } from './schema'
import { forExport, mergeConfig } from './transfer'
import {
  visibility,
  visibleJournal,
  setHidden,
  connections,
  tasksForCompletion,
} from './visibility'
import { repeatsDue } from './taskRepeats'
import { removeTask } from './tasks'
import { completionReason, requiredWork } from './requiredTasks'
function example() {
  return validate({
    projects: [
      { id: 'p', name: 'Проект', goal: '', activity: '', state: 'Активен', from: '', until: '' },
    ],
    tasks: [
      {
        id: 't',
        project: 'p',
        title: 'Книга',
        status: 'Готово',
        rank: 1,
        code: '',
        activity: '',
        parent: '',
        importance: 'P1',
        due: '',
        horizon: '',
        mode: 'S',
        area: '',
        kind: '',
        assignee: '',
        energy: 5,
        focus: 5,
        minutes: 25,
        dependencies: [],
      },
    ],
    entries: [
      {
        id: 'e',
        start: 5,
        duration: 20,
        activity: { title: 'Книга', subject: '', group: '', taskId: 't', minutes: 25, icon: 'Sun' },
      },
    ],
  })
}
test('откат конфигурации сохраняет часы, прежние названия и прогресс до возврата объекта', () => {
  const d = example()
  const c = configuration(d)
  expect(c.entries).toEqual([])
  expect(c.tasks[0].status).toBe('В планах')
  const old = joinBranches(validate({ entries: [] }), journalPart(d))
  expect(old.entries[0].associations?.[0].projectName).toBe('Проект')
  c.projects[0].name = 'Новое название'
  const restored = joinBranches(c, journalPart(old))
  expect(restored.tasks[0].status).toBe('Готово')
  expect(restored.entries).toEqual(d.entries)
  expect(restored.detached).toBeUndefined()
})
test('при восстановлении таймер останавливается на времени снимка', () => {
  const d = example()
  d.timer = { activity: d.entries[0].activity, intervals: [[100, null]], id: 't', notified: false }
  expect(resumeSnapshot(d, 150).timer?.intervals).toEqual([[100, 150]])
})

test('публичный файл исключает иерархию, ссылки, шаги, планы и файлы приватных объектов, оставляя скрытые', () => {
  const d = example()
  const t = d.tasks[0]
  t.hidden = true
  t.dependencies = ['secret']
  t.pomodoro = { steps: [{ subtaskId: 'secret', title: 'секрет', minutes: 1 }], repeats: 1 }
  d.tasks.push(
    { ...t, id: 'secret', title: 'секрет', private: true },
    { ...t, id: 'child', title: 'секрет', parent: 'secret' },
  )
  d.projects.push({ ...d.projects[0], id: 'personal', private: true, name: 'секрет' })
  d.tasks.push({ ...t, id: 'other', title: 'секрет', project: 'personal' })
  d.projectPages.push({ id: 's', projectId: 'personal', title: 'секрет', blocks: [], updatedAt: 1 })
  d.plans.push({
    id: 'plan',
    task: 'secret',
    name: 'секрет',
    habit: false,
    repeat: 'Один раз',
    date: '',
    start: 0,
    minutes: 1,
    done: [],
    skip: [],
  })
  const c = forExport(d, 'public', { pages: true, files: true })
  expect(c.tasks).toHaveLength(1)
  expect(c.tasks[0]).toMatchObject({ hidden: true, status: 'В планах', dependencies: [] })
  expect(JSON.stringify(c)).not.toMatch(/secret|секрет|personal/)
  expect(c.entries).toEqual([])
  expect(d.tasks[0].dependencies).toEqual(['secret'])
})
test('выборочный импорт копирует обязательные связи без замены локального прогресса', () => {
  const d = example()
  const c = mergeConfig(d, d, new Set(['task:t'])).data
  expect(c.projects).toHaveLength(2)
  expect(c.projects[1].id).not.toBe('p')
  expect(c.tasks[1]).toMatchObject({
    project: c.projects[1].id,
    title: 'Книга (2)',
    status: 'В планах',
  })
  expect(c.tasks[0]).toEqual(d.tasks[0])
  expect(c.entries).toEqual(d.entries)
})
test('последняя видимая группа скрывает занятие, проект и задачи, ручное скрытие сохраняется', () => {
  const d = example()
  d.customGroups = { a: { name: 'А', color: 'red' }, b: { name: 'Б', color: 'blue' } }
  d.catalog = [
    {
      id: 'one',
      title: 'Код',
      minutes: null,
      subject: '',
      group: 'a',
      extraGroups: [{ id: 'b', name: 'Б' }],
      icon: 'Sun',
    },
  ]
  d.projects[0].activity = 'Код'
  d.tasks.push({ ...d.tasks[0], id: 'sub', parent: 't', project: '', hidden: true })
  setHidden(d, { kind: 'group', id: 'a' }, true)
  expect(visibleJournal(d).catalog).toHaveLength(1)
  const b = { kind: 'group' as const, id: 'b' }
  const change = setHidden(d, b, true)
  expect(change.items).toHaveLength(4)
  expect(visibleJournal(d).entries).toHaveLength(0)
  expect(connections(d, b)?.records).toHaveLength(1)
  setHidden(d, b, false)
  expect(visibleJournal(d).tasks.map((t) => t.id)).toEqual(['t'])
  expect(visibleJournal(d).entries).toHaveLength(1)
  expect(visibility(d).get('task', 'sub')?.reason).toBe('Скрыто вручную')
})
test('нельзя скрыть таймер на паузе, скрытие приостанавливает автоповтор', () => {
  const d = example()
  const target = { kind: 'project' as const, id: 'p' }
  d.pausedTimers.push({
    id: 's',
    activity: d.entries[0].activity,
    notified: false,
    intervals: [[1, 2]],
  })
  expect(() => setHidden(d, target, true)).toThrow('таймер')
  expect(d.projects[0].hidden).toBeUndefined()
  d.pausedTimers = []
  d.tasks[0].repeat = {
    mode: 'auto',
    from: '2026-01-01',
    frequency: { kind: 'daily' },
    limit: 3,
    created: 0,
  }
  expect(repeatsDue(d, '2026-01-02')).toBe(true)
  setHidden(d, target, true)
  expect(repeatsDue(d, '2026-01-02')).toBe(false)
})
test('удаление приватного родителя не раскрывает оставшиеся подзадачи', () => {
  const d = example()
  d.tasks[0].private = true
  d.tasks.push({ ...d.tasks[0], private: false, id: 'sub', parent: 't', title: 'Личная' })
  removeTask(d, 't')
  expect(d.tasks[0].private).toBe(true)
  expect(forExport(d, 'public').tasks).toEqual([])
})
test('скрытые по связи обязательные задачи по-прежнему объясняют блокировку завершения', () => {
  const d = example()
  d.catalog = [
    { id: 'one', title: 'Чтение', hidden: true, minutes: 10, group: '', subject: '', icon: 'Sun' },
  ]
  d.tasks[0].activity = 'Чтение'
  d.tasks[0].status = 'В работе'
  const view = visibleJournal(d)
  expect(view.tasks).toHaveLength(0)
  expect(completionReason(requiredWork(tasksForCompletion(view)).projects.get('p'))).toContain(
    'скрытая',
  )
})

test('позиция внутри дня переживает восстановление, перенос серии обновляет ссылки и сохраняет приватность', () => {
  const d = example()
  const original = d.tasks[0]
  original.repeat = {
    mode: 'auto',
    from: '2026-06-01',
    start: '2026-06-01',
    frequency: { kind: 'intraday', times: ['08:00', '13:00', '19:00'] },
    slot: 2,
    created: 1,
    limit: null,
  }
  original.habit = true
  d.tasks.push({
    ...original,
    id: 'repeat',
    repeat: undefined,
    repeatOf: original.id,
    slotTime: '13:00',
    startsOn: '2026-06-01',
    title: 'День',
    status: 'В планах',
  })
  const c = configuration(d)
  expect(c.tasks[0].repeat).not.toHaveProperty('slot')
  const restored = joinBranches(c, journalPart(d))
  expect(restored.tasks[0].repeat).toEqual(original.repeat)
  const imported = mergeConfig(d, d).data
  expect(imported.tasks[3].repeatOf).toBe(imported.tasks[2].id)
  original.private = true
  expect(forExport(d, 'public').tasks[0]).not.toHaveProperty('repeatOf')
})
