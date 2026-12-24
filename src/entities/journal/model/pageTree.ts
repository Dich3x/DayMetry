import { insertBlocks, type BlockPosition, textBlock, type DocumentPage } from './documents'

// The page block is the single source of truth for both parent and position.
export function pageTree(pages: DocumentPage[]) {
  const byId = new Map(pages.map((page) => [page.id, page]))
  if (byId.size !== pages.length) throw Error('Повторяющийся идентификатор страницы.')
  const parents = new Map<string, DocumentPage>()
  const children = new Map<string, DocumentPage[]>()
  for (const page of pages) {
    const nested: DocumentPage[] = []
    for (const block of page.blocks) {
      if (block.kind !== 'page') continue
      const child = byId.get(block.pageId)
      if (!child || child.projectId !== page.projectId)
        throw Error('Вложенная страница не найдена в проекте.')
      if (parents.has(child.id)) throw Error('У страницы может быть только один родитель.')
      parents.set(child.id, page)
      nested.push(child)
    }
    children.set(page.id, nested)
  }
  const roots = pages.filter((page) => !parents.has(page.id))
  const outline: { page: DocumentPage; depth: number }[] = []
  const stack = roots.map((page) => ({ page, depth: 0 })).reverse()
  while (stack.length) {
    const row = stack.pop()!
    outline.push(row)
    const nested = children.get(row.page.id)!
    for (let i = nested.length - 1; i >= 0; i--) stack.push({ page: nested[i], depth: row.depth + 1 })
  }
  if (outline.length !== pages.length) throw Error('Страница не может быть вложена в саму себя.')
  function ancestors(id: string) {
    const path: DocumentPage[] = []
    let parent = parents.get(id)
    while (parent) {
      path.push(parent)
      parent = parents.get(parent.id)
    }
    return path.reverse()
  }
  return { byId, parents, children, roots, outline, ancestors }
}

export type PageTree = ReturnType<typeof pageTree>

export function changeParent(
  pages: DocumentPage[],
  id: string,
  parentId: string,
  position?: BlockPosition,
) {
  const tree = pageTree(pages)
  const page = tree.byId.get(id)
  const before = tree.parents.get(id)
  const after = tree.byId.get(parentId)
  if (!page || (parentId && after?.projectId !== page.projectId))
    throw Error('Страница не найдена в проекте.')
  if (parentId === id || tree.ancestors(parentId).some((p) => p.id === id))
    throw Error('Нельзя перенести страницу внутрь неё самой.')
  if (before === after) return
  if (before) {
    before.blocks = before.blocks.filter((b) => b.kind !== 'page' || b.pageId !== id)
    before.updatedAt = Date.now()
  }
  if (after) {
    insertBlocks(after.blocks, [{ kind: 'page', id: crypto.randomUUID(), pageId: id }], position)
    after.updatedAt = Date.now()
  }
}

export function savePage(
  pages: DocumentPage[],
  details: Pick<DocumentPage, 'projectId' | 'title' | 'icon' | 'color'>,
  parentId: string,
  existingId?: string,
  position?: BlockPosition,
) {
  let page: DocumentPage
  if (existingId) {
    const initial = pages.find((p) => p.id === existingId && p.projectId === details.projectId)
    if (!initial) throw Error('Страница удалена')
    page = initial
  } else {
    page = { ...details, id: crypto.randomUUID(), blocks: [textBlock()], updatedAt: Date.now() }
    pages.push(page)
  }
  changeParent(pages, page.id, parentId, position)
  Object.assign(page, details, { updatedAt: Date.now() })
  return page.id
}

export function removePage(pages: DocumentPage[], id: string) {
  const index = pages.findIndex((p) => p.id === id)
  if (index === -1) return
  const page = pages[index]
  const parent = pageTree(pages).parents.get(id)
  // Promote children in place instead of removing their pages and attachments.
  if (parent) {
    const position = parent.blocks.findIndex((b) => b.kind === 'page' && b.pageId === id)
    parent.blocks.splice(position, 1, ...page.blocks.filter((b) => b.kind === 'page'))
    parent.updatedAt = Date.now()
  }
  pages.splice(index, 1)
}
