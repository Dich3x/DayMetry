import { useEffect, useRef } from 'react'
import { deletePage, savePage, update, type BlockPosition, type PageTree } from '@/entities/journal'
import { AppearancePicker } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'

export type PageDraft = { id?: string; parentId: string; position?: BlockPosition }
type FormProps = {
  projectId: string
  tree: PageTree
  draft: PageDraft
  open: (id?: string) => void
  cancel: () => void
}

export function PageForm({ projectId, tree, draft, open, cancel }: FormProps) {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const initial = tree.byId.get(draft.id ?? '')
  const options = tree.outline.filter(
    ({ page }) => !initial || (page !== initial && !tree.ancestors(page.id).includes(initial)),
  )
  async function remove() {
    if (!initial) return
    const promote = tree.children.get(initial.id)?.length
      ? ' Вложенные страницы с их файлами поднимутся на уровень выше.'
      : ''
    if (
      !confirm(
        'Удалить страницу «' + initial.title + '», её текст и прикреплённые к ней файлы?' + promote,
      )
    )
      return
    await deletePage(initial.id)
    if (mounted.current) open(tree.parents.get(initial.id)?.id)
  }
  return (
    <form
      data-editor
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const details = { projectId, title: String(fd.get('title')).trim(), ...readAppearance(fd) }
        let id = ''
        await update((d) => {
          id = savePage(
            d.projectPages,
            details,
            String(fd.get('parent') ?? draft.parentId),
            draft.id,
            draft.position,
          )
        })
        if (mounted.current) open(id)
      }}
    >
      <label>
        Название страницы
        <input autoFocus required pattern=".*\S.*" name="title" defaultValue={initial?.title} />
      </label>
      <label>
        Родительская страница
        <select disabled={!!draft.position} name="parent" defaultValue={draft.parentId}>
          <option value="">Верхний уровень проекта</option>
          {options.map(({ page, depth }) => (
            <option key={page.id} value={page.id}>
              {'　'.repeat(Math.min(depth, 12))}
              {page.title}
            </option>
          ))}
        </select>
      </label>
      <AppearancePicker value={initial} fallback="BookOpen" />
      <div className="flex items-center flex-wrap gap-3">
        <button className="primary">{initial ? 'Сохранить страницу' : 'Создать страницу'}</button>
        <button type="button" className="link" onClick={cancel}>
          Отмена
        </button>
        {initial && (
          <button type="button" className="danger ml-auto" onClick={remove}>
            Удалить страницу
          </button>
        )}
      </div>
    </form>
  )
}
