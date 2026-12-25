import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, Plus, Pencil } from 'lucide-react'
import { type Journal, type Activity, project } from '@/entities/journal'
import { ProjectPages } from '@/features/project-page'
import { TaskList } from '@/widgets/task-list'
import { Mark } from '@/shared/ui/AppearancePicker'
import { MultiSelect } from '@/shared/ui/MultiSelect'
import { ProjectEditor } from './ProjectEditor'
import { useEditing } from '@/shared/lib/editing'
import './projects.css'

export default function Projects({ data, start }: { data: Journal; start: (a: Activity) => void }) {
  const [query, setQuery] = useSearchParams()
  const current = data.projects.find((p) => p.id === query.get('project'))
  const [status, setStatus] = useState<string[]>([])
  const [editing, edit] = useState(false)
  const canEdit = useEditing()
  const projects = data.projects.filter((p) => !status.length || status.includes(p.state))
  if (canEdit && editing)
    return (
      <ProjectEditor
        data={data}
        initial={current}
        close={(id) => {
          edit(false)
          if (id) setQuery({ project: id })
          else if (id === null) setQuery({}, { replace: true })
        }}
      />
    )
  if (!current)
    return (
      <div className="stack">
        <div className="heading">
          <MultiSelect
            label="Статус"
            options={project.shape.state.options.map((id) => ({ id, label: id }))}
            values={status}
            change={setStatus}
          />
          {canEdit && (
            <button className="primary" onClick={() => edit(true)}>
              <Plus size={18} />
              Проект
            </button>
          )}
        </div>
        <div className="project-grid">
          {projects.map((p) => {
            const tasks = data.tasks.filter((t) => t.project === p.id)
            const done = tasks.filter((t) => t.status === 'Готово').length
            return (
              <button
                className="panel box stack text-left project-card"
                key={p.id}
                onClick={() => setQuery({ project: p.id })}
              >
                <div className="heading">
                  <span className="symbol" style={{ color: p.color ?? 'var(--accent)' }}>
                    <Mark item={{ ...p, icon: p.icon ?? 'Folder' }} size={22} />
                  </span>
                  <small>{p.state}</small>
                </div>
                <h2>{p.name}</h2>
                <p className="grow">{p.goal}</p>
                <small>
                  Задачи · {done} из {tasks.length} · Страниц ·{' '}
                  {data.projectPages.filter((page) => page.projectId === p.id).length}
                </small>
                <progress style={{ accentColor: p.color }} value={done} max={tasks.length || 1} />
              </button>
            )
          })}
          {!projects.length && !canEdit && <p>Нет проектов для отображения.</p>}
          {!projects.length && canEdit && (
            <button className="panel box new-project" onClick={() => edit(true)}>
              <Plus /> Создать проект
            </button>
          )}
        </div>
      </div>
    )
  return (
    <div key={current.id} className="stack">
      <div className="heading">
        <button className="link" onClick={() => setQuery({})}>
          <ChevronLeft size={17} />
          Все проекты
        </button>
        {canEdit && (
          <button className="link" onClick={() => edit(true)}>
            <Pencil size={15} />
            Изменить проект
          </button>
        )}
      </div>
      <section className="panel box stack">
        <div className="flex items-center gap-3">
          <Mark item={{ ...current, icon: current.icon ?? 'Folder' }} size={26} />
          <h2>{current.name}</h2>
        </div>
        {current.goal && <p>{current.goal}</p>}
        <small>
          {[current.state, current.activity, current.from, current.until].filter(Boolean).join(' · ')}
        </small>
      </section>
      <ProjectPages
        pages={data.projectPages.filter((page) => page.projectId === current.id)}
        projectId={current.id}
      />
      <TaskList data={data} project={current.id} start={start} />
    </div>
  )
}
