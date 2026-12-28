import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, Plus, Pencil, ListChecks, FileText } from 'lucide-react'
import {
  tasksForCompletion,
  completionReason,
  projectStateLabels,
  requiredWork,
  type Project,
} from '@/entities/journal'
import { ProjectPages } from '@/features/project-page'
import { TaskList, type TaskListProps } from '@/widgets/task-list'
import { Mark } from '@/shared/ui/AppearancePicker'
import { MultiSelect, toggleOption } from '@/shared/ui/MultiSelect'
import { ProgressGrid, ProgressList } from '@/shared/ui/ProgressList'
import { ProjectActions } from './ProjectActions'
import { ProjectEditor } from './ProjectEditor'
import { useEditing } from '@/shared/lib/editing'
import './projects.css'

const lists = [
  { title: 'Не начаты', empty: 'Нет новых проектов' },
  { title: 'В работе', empty: 'Начните проект или одну из его задач.' },
  { title: 'Завершены', empty: 'Нет завершённых проектов' },
] as const

function listFor(project: Project) {
  if (project.state === 'Не начат') return 'Не начаты'
  if (project.state === 'Завершён') return 'Завершены'
  return 'В работе'
}

export default function Projects({ data, start, stop }: TaskListProps) {
  const [query, setQuery] = useSearchParams()
  const current = data.projects.find((p) => p.id === query.get('project'))
  const [status, setStatus] = useState<string[]>([])
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [editing, edit] = useState(false)
  const canEdit = useEditing()
  const visible = lists.filter((list) => !status.length || status.includes(list.title))
  const required = useMemo(() => requiredWork(tasksForCompletion(data)).projects, [data])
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
            options={lists.map(({ title }) => ({ id: title, label: title }))}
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
        <ProgressGrid count={visible.length}>
          {visible.map(({ title, empty }) => {
            const projects = data.projects.filter((p) => listFor(p) === title)
            return (
              <ProgressList
                key={title}
                title={title}
                count={projects.length}
                expanded={!collapsed.includes(title)}
                toggle={() => setCollapsed(toggleOption(collapsed, title))}
                empty={empty}
              >
                {projects.map((p) => {
                  const tasks = data.tasks.filter((t) => t.project === p.id)
                  const done = tasks.filter((t) => t.status === 'Готово').length
                  const pages = data.projectPages.filter((page) => page.projectId === p.id).length
                  return (
                    <article key={p.id} aria-label={p.name} className="project-card">
                      <button
                        type="button"
                        className="flex w-full min-w-0 flex-col gap-2 text-left"
                        onClick={() => setQuery({ project: p.id })}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className="symbol project-symbol"
                            style={{ color: p.color ?? 'var(--accent)' }}
                          >
                            <Mark item={{ ...p, icon: p.icon ?? 'Folder' }} size={24} />
                          </span>
                          <span className="min-w-0 project-name">
                            <b>{p.name}</b>
                            <small className={p.state === 'Пауза' ? 'project-paused' : ''}>
                              {p.state === 'Пауза' ? 'На паузе' : projectStateLabels[p.state]}
                            </small>
                          </span>
                        </span>
                        {p.goal && <span className="text-sm line-clamp-2">{p.goal}</span>}
                        <span className="project-card-counts">
                          <small>
                            <ListChecks size={16} /> Задачи · {done} из {tasks.length}
                          </small>
                          <small>
                            <FileText size={16} /> Страниц · {pages}
                          </small>
                        </span>
                        {tasks.length > 0 && (
                          <span className="project-card-progress">
                            <progress
                              aria-label="Выполнено задач"
                              style={{ color: p.color }}
                              value={done}
                              max={tasks.length}
                            />
                            <b>{Math.round((done / tasks.length) * 100)}%</b>
                          </span>
                        )}
                      </button>
                      <ProjectActions project={p} reason={completionReason(required.get(p.id))} />
                    </article>
                  )
                })}
              </ProgressList>
            )
          })}
        </ProgressGrid>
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
      <section className="panel box stack project-detail">
        <div className="flex items-center gap-3">
          <span
            className="symbol project-symbol project-symbol-detail"
            style={{ color: current.color ?? 'var(--accent)' }}
          >
            <Mark item={{ ...current, icon: current.icon ?? 'Folder' }} size={26} />
          </span>
          <h2>{current.name}</h2>
        </div>
        {current.goal && <p>{current.goal}</p>}
        <small>
          {[projectStateLabels[current.state], current.activity, current.from, current.until]
            .filter(Boolean)
            .join(' · ')}
        </small>
        <ProjectActions project={current} reason={completionReason(required.get(current.id))} />
      </section>
      <ProjectPages
        pages={data.projectPages.filter((page) => page.projectId === current.id)}
        projectId={current.id}
      />
      <TaskList data={data} project={current.id} start={start} stop={stop} />
    </div>
  )
}
