import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Pencil, Plus } from 'lucide-react'
import { deletePage, editPage, textBlock, update, type DocumentPage } from '@/entities/journal'
import { AppearancePicker, Mark } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'
import { BlockEditor } from './BlockEditor'
import './pages.css'

export function ProjectPages({ projectId, pages }: { projectId: string; pages: DocumentPage[] }) {
  const [query, navigate] = useSearchParams()
  const [form, setForm] = useState<'new' | 'edit'>()
  const current = pages.find((page) => page.id === query.get('page')) ?? pages[0]
  const initial = form === 'edit' ? current : undefined

  function open(id?: string) {
    navigate(id ? { project: projectId, page: id } : { project: projectId })
    setForm(undefined)
  }
  return (
    <section className="panel box stack project-pages">
      <div className="heading">
        <h2>Страницы</h2>
        <button className="link" onClick={() => setForm('new')}>
          <Plus size={16} />
          Новая страница
        </button>
      </div>
      {pages.length > 0 && (
        <div className="page-links">
          {pages.map((page) => (
            <button key={page.id} onClick={() => open(page.id)} aria-pressed={!form && page === current}>
              <Mark item={{ ...page, icon: page.icon ?? 'BookOpen' }} size={17} />
              {page.title}
            </button>
          ))}
        </div>
      )}
      {form ? (
        <form
          key={initial?.id ?? 'new'}
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            const details = { title: String(fd.get('title')).trim(), ...readAppearance(fd) }
            if (initial) {
              await editPage(initial.id, (p) => Object.assign(p, details))
              setForm(undefined)
            } else {
              const id = crypto.randomUUID()
              await update((d) =>
                d.projectPages.push({
                  id,
                  projectId,
                  ...details,
                  blocks: [textBlock()],
                  updatedAt: Date.now(),
                }),
              )
              open(id)
            }
          }}
        >
          <label>
            Название страницы
            <input autoFocus required pattern=".*\S.*" name="title" defaultValue={initial?.title} />
          </label>
          <AppearancePicker value={initial} fallback="BookOpen" />
          <div className="flex items-center flex-wrap gap-3">
            <button className="primary">{initial ? 'Сохранить страницу' : 'Создать страницу'}</button>
            <button type="button" className="link" onClick={() => setForm(undefined)}>
              Отмена
            </button>
            {initial && (
              <button
                type="button"
                className="danger ml-auto"
                onClick={async () => {
                  if (
                    !confirm(
                      'Удалить страницу «' + initial.title + '» вместе со всеми блоками и вложениями?',
                    )
                  )
                    return
                  await deletePage(initial.id)
                  open()
                }}
              >
                Удалить страницу
              </button>
            )}
          </div>
        </form>
      ) : current ? (
        <article key={current.id} className="paper">
          <div className="heading">
            <h3>
              <Mark item={current} size={24} />
              {current.title}
            </h3>
            <button
              className="round shrink-0"
              aria-label="Изменить страницу"
              onClick={() => setForm('edit')}
            >
              <Pencil />
            </button>
          </div>
          <BlockEditor page={current} />
        </article>
      ) : (
        <p className="text-[var(--muted)]">Создайте страницу для заметок, списков и файлов проекта.</p>
      )}
    </section>
  )
}
