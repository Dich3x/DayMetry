import { Hint } from '@/shared/ui/Hint'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronRight, Pencil, Plus } from 'lucide-react'
import { pageTree, type DocumentPage } from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { BlockEditor } from './BlockEditor'
import { PageForm, type PageDraft } from './PageForm'
import './pages.css'

export function ProjectPages({ projectId, pages }: { projectId: string; pages: DocumentPage[] }) {
  const [query, navigate] = useSearchParams()
  const [draft, setDraft] = useState<PageDraft>()
  const editing = useEditing()
  const tree = pageTree(pages)
  const current = tree.byId.get(query.get('page') ?? '') ?? tree.roots[0]
  const path = current ? tree.ancestors(current.id) : []
  function open(id?: string) {
    navigate(id ? { project: projectId, page: id } : { project: projectId })
    setDraft(undefined)
  }
  return (
    <section className="panel box stack project-pages">
      <div className="heading">
        <h2>Страницы</h2>
        {editing && (
          <button className="link" onClick={() => setDraft({ parentId: '' })}>
            <Plus size={16} />
            Новая страница
          </button>
        )}
      </div>
      {editing && draft ? (
        <PageForm
          key={draft.id ?? draft.parentId + '-new'}
          projectId={projectId}
          tree={tree}
          draft={draft}
          open={open}
          cancel={() => setDraft(undefined)}
        />
      ) : current ? (
        <div className="notebook">
          <div className="page-links" role="group" aria-label="Страницы проекта">
            {tree.outline.map(({ page, depth }) => (
              <button
                key={page.id}
                style={{ paddingInlineStart: 10 + Math.min(depth, 6) * 15 }}
                onClick={() => open(page.id)}
                aria-current={page === current ? 'page' : undefined}
              >
                {depth > 0 && <span className="branch" aria-hidden="true" />}
                <Mark item={{ ...page, icon: page.icon ?? 'BookOpen' }} size={17} />
                {page.title}
              </button>
            ))}
          </div>
          <article key={current.id} className="paper">
            {path.length > 0 && (
              <div className="page-path" role="group" aria-label="Путь к странице">
                {path.map((page) => (
                  <button key={page.id} onClick={() => open(page.id)}>
                    {page.title}
                    <ChevronRight size={14} />
                  </button>
                ))}
              </div>
            )}
            <div className="heading">
              <h3>
                <Mark item={current} size={24} />
                {current.title}
              </h3>
              {editing && (
                <button
                  className="round shrink-0"
                  aria-label="Изменить страницу"
                  onClick={() =>
                    setDraft({ id: current.id, parentId: tree.parents.get(current.id)?.id ?? '' })
                  }
                >
                  <Pencil />
                </button>
              )}
            </div>
            <BlockEditor
              page={current}
              byId={tree.byId}
              open={open}
              createChild={(position) => setDraft({ parentId: current.id, position })}
            />
          </article>
        </div>
      ) : (
        <div>
          <p className="text-[var(--muted)]">Страниц пока нет.</p>
          {editing && <Hint short="Создайте страницу для заметок и файлов." detailed="Создайте страницу для заметок, списков и файлов проекта." />}
        </div>
      )}
    </section>
  )
}
