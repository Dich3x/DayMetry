import { test, expect } from 'vitest'
import { importJournal } from './archive'
import { moveBlock, textBlock, type Block } from '../model/documents'

const project = {
  id: 'project',
  name: 'Задачи',
  goal: '',
  activity: '',
  state: 'Активен',
  from: '',
  until: '',
}
const journal = { projects: [project], entries: [], values: [null, null, null, null, null] }
const file = { kind: 'file', id: 'file', name: 'test.txt', size: 1 }
const page = { id: 'one', projectId: 'project', title: 'Заметки', blocks: [file], updatedAt: 123 }
const data = { ...journal, projectPages: [page] }

test('старые копии открываются без страниц и вложений', () => {
  const copy = importJournal(JSON.stringify({ version: 1, data: journal }))
  expect(copy.files).toEqual([])
  expect(copy.data.projectPages).toEqual([])
})
test('отклоняет чужие, обрезанные и повторяющиеся вложения', () => {
  const entry = { id: 'file', content: 'AQ==' }
  for (const files of [
    [],
    [{ ...entry, id: 'missing' }],
    [{ ...entry, content: 'AQI=' }],
    [entry, entry],
  ]) {
    expect(() => importJournal(JSON.stringify({ version: 2, data, files }))).toThrow()
  }
  const duplicate = { ...journal, projectPages: [page, { ...page, id: 'two' }] }
  expect(() => importJournal(JSON.stringify({ version: 2, data: duplicate }))).toThrow()
})
test('переносит блок целиком в пределах страницы', () => {
  const title = textBlock('heading')
  const todo = { ...textBlock('todo'), checked: true, text: 'Купить хлеб' }
  const blocks: Block[] = [title, todo]
  moveBlock(blocks, title.id, -1)
  moveBlock(blocks, todo.id, 1)
  expect(blocks).toEqual([title, todo])
  moveBlock(blocks, todo.id, -1)
  expect(blocks).toEqual([todo, title])
})

test('копия с другого устройства может явно содержать только описание файла', () => {
  const copy = importJournal(JSON.stringify({ version: 2, data, files: [], unavailable: [file.id] }))
  expect(copy.files).toEqual([])
  expect(copy.unavailable).toEqual([file.id])
})

test('восстановление не оставляет страницы без доступного проекта', () => {
  const snapshot = { ...data, projects: [] }
  expect(() =>
    importJournal(JSON.stringify({ version: 2, data: snapshot, unavailable: [file.id] })),
  ).toThrow('Для страницы не найден проект.')
})
test('старый архив с неоднозначными идентификаторами отклоняется', () => {
  expect(() =>
    importJournal(
      JSON.stringify({
        version: 1,
        data: { ...journal, projects: [project, { ...project, private: true }] },
      }),
    ),
  ).toThrow('идентификатор')
})
