import { test, expect } from 'vitest'
import { changeParent, pageTree, removePage, savePage } from './pageTree'
import type { DocumentPage } from './documents'

function hierarchy() {
  const pages: DocumentPage[] = []
  const add = (title: string, parentId = '') => savePage(pages, { projectId: 'one', title }, parentId)
  const root = add('План')
  const child = add('Дела', root)
  const leaf = add('Список', child)
  return { pages, root, child, leaf }
}
test('порядок страниц задаётся расположением ссылок, переименование его сохраняет', () => {
  const { pages, root, child, leaf } = hierarchy()
  expect(
    pageTree(pages)
      .ancestors(leaf)
      .map((p) => p.id),
  ).toEqual([root, child])
  changeParent(pages, leaf, root)
  savePage(pages, { projectId: 'one', title: 'Проект' }, root, child)
  expect(
    pageTree(pages)
      .children.get(root)
      ?.map((p) => p.id),
  ).toEqual([child, leaf])
  changeParent(pages, child, '')
  expect(pageTree(pages).roots.map((p) => p.id)).toEqual([root, child])
})
test('нельзя создать цикл, сослаться на чужую страницу или присвоить двух родителей', () => {
  const { pages, root, leaf } = hierarchy()
  expect(() => changeParent(pages, root, leaf)).toThrow()
  expect(() => changeParent(pages, leaf, leaf)).toThrow()
  const extra = savePage(pages, { projectId: 'two', title: 'Другой проект' }, '')
  expect(() => changeParent(pages, leaf, extra)).toThrow()
  pages[2].blocks.push({ kind: 'page', pageId: root, id: 'link' })
  expect(() => pageTree(pages)).toThrow(/саму себя/)
  pages[2].blocks.pop()
  pages[0].blocks.push({ kind: 'page', pageId: leaf, id: 'link' })
  expect(() => pageTree(pages)).toThrow(/один родитель/)
})
test('удаление страницы сохраняет вложенные страницы и их файлы', () => {
  const { pages, root, child, leaf } = hierarchy()
  pages[2].blocks.push({ kind: 'file', id: 'file', name: 'текст.txt', size: 4 })
  removePage(pages, child)
  expect(pageTree(pages).parents.get(leaf)?.id).toBe(root)
  removePage(pages, root)
  expect(pageTree(pages).roots[0].blocks.at(-1)?.kind).toBe('file')
})
