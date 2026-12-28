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
