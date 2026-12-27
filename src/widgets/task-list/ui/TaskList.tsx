import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightLeft, Play, Square } from 'lucide-react'
import { TaskEditor } from '@/features/edit-task'
import { MultiSelect } from '@/shared/ui/MultiSelect'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { Modal } from '@/shared/ui/Modal'
import {
  type Journal,
  type Activity,
  type Task,
  blocked,
  activityFor,
  update,
  timeLabel,
  timerLabel,
} from '@/entities/journal'

export type TaskListProps = {
  data: Journal
  start: (a: Activity) => void
  stop: () => void
  project?: string
}

export function TaskList({ data, start, stop, project }: TaskListProps) {
  const [editing, edit] = useState<Task | 'new'>()
  const canEdit = useEditing()
  const [selected, select] = useState('')
  const details = data.tasks.find((t) => t.id === selected)
  const [projects, filterProjects] = useState<string[]>([])
  const [modes, filterModes] = useState<string[]>([])
  const [importance, filterImportance] = useState<string[]>([])
  const [status, filterStatus] = useState<string[]>([])
  const current = data.timer?.activity
  const eligible = data.tasks.filter(
    (t) =>
      (!project || t.project === project) &&
      (!projects.length || projects.includes(t.project)) &&
      (!modes.length || modes.includes(t.mode)) &&
      (!importance.length || importance.includes(t.importance)) &&
      (!status.length || status.includes(t.status)),
  )
  const rows = eligible.sort((a, b) =>
    project
      ? a.rank - b.rank
      : a.importance.localeCompare(b.importance) ||
        a.project.localeCompare(b.project) ||
        (a.project ? a.rank - b.rank : 0),
  )
  if (canEdit && editing)
    return (
      <TaskEditor
        data={data}
        initial={editing === 'new' ? undefined : editing}
        project={project}
        close={() => edit(undefined)}
      />
    )
  return (
    <section className="panel box stack">
      <div className="heading">
        <h2>Задачи · {rows.length}</h2>
        {canEdit && (
          <button className="link" onClick={() => edit('new')}>
            + Задача
          </button>
        )}
      </div>
      {!project && (
        <Link className="link self-start" to="/projects">
          Открыть проекты →
        </Link>
      )}
      {!!data.tasks.length && (
        <details>
          <summary>Фильтры</summary>
          <div className="fields items-start mt-3">
            {!project && (
              <MultiSelect
                label="Проекты"
                options={[
                  { id: '', label: 'Без проекта' },
                  ...data.projects.map((p) => ({ id: p.id, label: p.name })),
                ]}
                values={projects}
                change={filterProjects}
              />
            )}
            <MultiSelect
              label="Исполнение"
              options={Array.from(new Set(data.tasks.map((t) => t.mode)), (id) => ({
                id,
                label: id === 'S' ? 'S — самостоятельно' : 'AI — делегировать нейросети',
              }))}
              values={modes}
              change={filterModes}
            />
            <MultiSelect
              label="Важность"
              options={Array.from(new Set(data.tasks.map((t) => t.importance)), (id) => ({
                id,
                label: id,
              }))}
              values={importance}
              change={filterImportance}
            />
            <MultiSelect
              label="Статус"
              options={Array.from(new Set(data.tasks.map((t) => t.status)), (id) => ({
                id,
                label: id,
              }))}
              values={status}
              change={filterStatus}
            />
          </div>
        </details>
      )}
      {!rows.length && (
        <p>
          {data.tasks.length
            ? 'Нет подходящих задач.'
            : canEdit
              ? 'Создайте задачу, чтобы добавить её в рекомендации.'
              : 'Задач пока нет.'}
        </p>
      )}
      <div>
        {rows.map((t) => {
          const running = current?.taskId === t.id
          const paused = data.pausedTimers.some((item) => item.activity.taskId === t.id)
          return (
            <div key={t.id} className="entry">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={t.status === 'Готово'}
                aria-label={'Готово ' + t.title}
                onChange={() =>
                  update((d) => {
                    const row = d.tasks.find((x) => x.id === t.id)
                    if (row) row.status = row.status === 'Готово' ? 'В планах' : 'Готово'
                  })
                }
              />
              <Mark item={t} />
              <button className="grow text-left" onClick={() => (canEdit ? edit(t) : select(t.id))}>
                <b>{t.title}</b>
                <small>
                  {[
                    t.mode,
                    t.importance,
                    data.projects.find((p) => p.id === t.project)?.name,
                    t.project ? '№ ' + t.rank : '',
                    data.tasks.find((x) => x.id === t.parent)?.title,
                    t.status,
                    paused ? 'На паузе' : '',
                    timerLabel(t),
                    t.due,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </button>
              {running ? (
                <button className="round" aria-label={'Остановить ' + t.title} onClick={stop}>
                  <Square />
                </button>
              ) : (
                !blocked(data, t) && (
                  <button
                    className="round"
                    aria-label={
                      (paused ? 'Продолжить ' : current ? 'Переключиться на ' : 'Начать ') + t.title
                    }
                    onClick={() => start(activityFor(data, t))}
                  >
                    {current ? <ArrowRightLeft /> : <Play />}
                  </button>
                )
              )}
            </div>
          )
        })}
      </div>
      {details && (
        <Modal title={details.title} close={() => select('')}>
          <div className="stack">
            <p>
              {[details.code, details.status, details.importance, details.mode, timerLabel(details)]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p>
              {[
                details.activity,
                details.kind,
                details.area,
                details.assignee,
                details.horizon,
                details.due,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {details.pomodoro && (
              <ol className="list-decimal pl-5">
                {details.pomodoro.steps.map((s, i) => (
                  <li key={i}>
                    {s.title} · {timeLabel(s)}
                  </li>
                ))}
              </ol>
            )}
            {details.dependencies.length > 0 && (
              <p>
                Сначала завершить —{' '}
                {data.tasks
                  .filter((t) => details.dependencies.includes(t.id))
                  .map((t) => t.title)
                  .join(', ')}
              </p>
            )}
          </div>
        </Modal>
      )}
    </section>
  )
}
