import { test, expect } from 'vitest'
import { task, nextPriority, taskError, type Task } from './tasks'
test('режимы старых задач читаются из копии', () => {
  expect(task.shape.mode.parse('Делегировать ИИ')).toBe('AI')
  expect(task.shape.mode.parse('Совместно')).toBe('S')
  expect(task.shape.mode.parse('Самостоятельно')).toBe('S')
  expect(task.shape.mode.safeParse('неизвестно').success).toBe(false)
})
test('номер занят только внутри проекта', () => {
  const t = { id: 'a', project: '1', rank: 4, dependencies: [] } as unknown as Task
  expect(nextPriority([t], '1')).toBe(5)
  expect(nextPriority([t], '2')).toBe(1)
  expect(taskError([t], { ...t, id: 'b' })).toContain('занят')
  expect(taskError([t], { ...t, id: 'b', project: '2' })).toBeUndefined()
})
