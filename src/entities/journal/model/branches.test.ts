import { test, expect } from 'vitest'
import { configuration, journalPart, joinBranches, resumeSnapshot } from './branches'
import { validate } from './schema'

export function example() {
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

import { forExport, mergeConfig } from './transfer'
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
  expect(c.tasks[1]).toMatchObject({ project: c.projects[1].id, title: 'Книга (2)', status: 'В планах' })
  expect(c.tasks[0]).toEqual(d.tasks[0])
  expect(c.entries).toEqual(d.entries)
})
