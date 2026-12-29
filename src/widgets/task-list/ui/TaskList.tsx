import { useMemo, useState } from 'react'
import { importanceLabels, executionLabels } from '@/shared/lib/taskLabels'
import { Link } from 'react-router-dom'
import {
  ArrowRightLeft,
  Flag,
  LockKeyhole,
  Play,
  Square,
  Folder,
  CirclePause,
  CirclePlay,
  Calendar,
  Clock,
} from 'lucide-react'
import { TaskEditor } from '@/features/edit-task'
import { MultiSelect, toggleOption } from '@/shared/ui/MultiSelect'
import { ProgressGrid, ProgressList } from '@/shared/ui/ProgressList'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { Modal } from '@/shared/ui/Modal'
import {
  type Journal,
  type Activity,
  type Task,
  type Timer,
  tasksForCompletion,
  completeData,
  taskActivity,
  taskRequirement,
  requiredWork,
  completionReason,
  draftTaskCopy,
  repeatLabel,
  timerTasks,
  timeLabel,
  timerLabel,
  timerClock,
  intervalTime,
  recordedTaskTimes,
  hasOpenDay,
  taskStatusLabels,
  unfinished,
} from '@/entities/journal'
import { TaskCompletion } from './TaskCompletion'
import { CompletedTaskActions } from './CompletedTaskActions'
import { TaskRepeats } from './TaskRepeats'
import './task-list.css'

const lists = [
  {
    status: 'В планах',
    title: 'Не начаты',
    empty: 'Нет новых задач',
  },
  {
    status: 'В работе',
    title: 'В работе',
    empty: 'Задачи появятся здесь после запуска таймера.',
  },
  {
    status: 'Готово',
    title: 'Завершены',
    empty: 'Нет завершённых задач',
  },
] as const

export type TaskListProps = {
  data: Journal
  start: (a: Activity) => void
  stop: () => void
  project?: string
}

export function TaskList({ data, start, stop, project }: TaskListProps) {
  const [editing, edit] = useState<{ task?: Task; copy?: boolean }>()
  const canEdit = useEditing()
  const [selected, select] = useState('')
  const [finishing, setFinishing] = useState('')
  const target = data.tasks.find((t) => t.id === finishing && t.status !== 'Готово')
  const details = data.tasks.find((t) => t.id === selected)
  const [projects, filterProjects] = useState<string[]>([])
  const [modes, filterModes] = useState<string[]>([])
  const [importance, filterImportance] = useState<string[]>([])
  const [requirements, filterRequirements] = useState<string[]>([])
  const [status, filterStatus] = useState<string[]>([])
  const [collapsed, setCollapsed] = useState<string[]>([])
  const visibleLists = lists.filter((list) => !status.length || status.includes(list.status))
  const timers = new Map(unfinished(data).map((timer) => [timer.activity.taskId, timer]))
  const options = useMemo(() => timerTasks(data), [data])
  const totals = useMemo(() => recordedTaskTimes(data.entries), [data.entries])
  const required = useMemo(() => requiredWork(tasksForCompletion(data)), [data])
  const eligible = data.tasks.filter(
    (t) =>
      (!project || t.project === project) &&
      (!projects.length || projects.includes(t.project)) &&
      (!modes.length || modes.includes(t.mode)) &&
      (!importance.length || importance.includes(t.importance)) &&
      (!requirements.length || requirements.includes(t.requirement)) &&
      (!status.length || status.includes(t.status)),
  )
  const rows = eligible.sort((a, b) =>
    project
      ? a.rank - b.rank
      : a.importance.localeCompare(b.importance) ||
        a.project.localeCompare(b.project) ||
        (a.project ? a.rank - b.rank : 0),
  )
  function showPlanned() {
    setCollapsed((values) => values.filter((s) => s !== 'В планах'))
    filterStatus((values) =>
      values.length && !values.includes('В планах') ? [...values, 'В планах'] : values,
    )
  }
  if (canEdit && editing)
    return (
      <TaskEditor
        data={data}
        initial={editing.task}
        copy={editing.copy}
        project={project}
        close={(saved) => {
          if (saved && editing.copy) showPlanned()
          edit(undefined)
        }}
      />
    )
  return (
    <section className="stack">
      <div className="heading flex-wrap gap-3">
        {project ? (
          <h2>Задачи · {rows.length}</h2>
        ) : (
          <Link className="link" to="/projects">
            Открыть проекты →
          </Link>
        )}
        {canEdit && (
          <button className="primary" onClick={() => edit({})}>
            + Задача
          </button>
        )}
      </div>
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
              label="Способ выполнения"
              options={Array.from(new Set(data.tasks.map((t) => t.mode)), (id) => ({
                id,
                label: executionLabels[id] ?? id,
              }))}
              values={modes}
              change={filterModes}
            />
            <MultiSelect
              label="Важность"
              options={Array.from(new Set(data.tasks.map((t) => t.importance)), (id) => ({
                id,
                label: importanceLabels[id] ?? id,
              }))}
              values={importance}
              change={filterImportance}
            />
            <MultiSelect
              label="Тип задачи"
              options={taskRequirement.options.map((id) => ({ id, label: id }))}
              values={requirements}
              change={filterRequirements}
            />
            <MultiSelect
              label="Статус"
              options={lists.map((list) => ({
                id: list.status,
                label: list.title,
              }))}
              values={status}
              change={filterStatus}
            />
          </div>
        </details>
      )}
      <ProgressGrid count={visibleLists.length}>
        {visibleLists.map(({ status: id, title, empty }) => {
          const items = rows.filter((t) => t.status === id)
          return (
            <ProgressList
              key={id}
              title={title}
              count={items.length}
              expanded={!collapsed.includes(id)}
              toggle={() => setCollapsed(toggleOption(collapsed, id))}
              empty={
                projects.length || modes.length || importance.length || requirements.length
                  ? 'Нет подходящих задач.'
                  : empty
              }
            >
              {items.map((t) => (
                <TaskRow
                  key={t.id}
                  data={data}
                  project={project}
                  start={start}
                  stop={stop}
                  task={t}
                  choice={options.get(t.id)?.item}
                  timer={timers.get(t.id)}
                  recordedMs={totals.get(t.id) ?? 0}
                  reason={completionReason(required.parents.get(t.id))}
                  complete={() => setFinishing(t.id)}
                  open={() => (canEdit ? edit({ task: t }) : select(t.id))}
                  copy={() =>
                    edit({
                      task: draftTaskCopy(completeData(data).tasks, t),
                      copy: true,
                    })
                  }
                  showPlanned={showPlanned}
                />
              ))}
            </ProgressList>
          )
        })}
      </ProgressGrid>
      {canEdit && target && (
        <TaskCompletion
          data={data}
          task={target}
          reason={completionReason(required.parents.get(target.id))}
          timer={timers.get(target.id)}
          close={() => setFinishing('')}
        />
      )}
      {details && (
        <Modal title={details.title} close={() => select('')}>
          <div className="stack">
            <p>
              {[
                details.code,
                taskStatusLabels[details.status],
                details.requirement,
                importanceLabels[details.importance],
                executionLabels[details.mode],
                timerLabel(details),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p>
              {[
                taskActivity(data, details)?.title,
                details.kind,
                details.area,
                details.assignee,
                details.horizon,
                details.due,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {details.repeat && <p>{repeatLabel(details.repeat)}</p>}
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

function TaskRow({
  data,
  project,
  start,
  stop,
  task: t,
  choice,
  reason,
  timer,
  recordedMs,
  open,
  complete,
  copy,
  showPlanned,
}: TaskListProps & {
  task: Task
  choice?: Activity
  reason?: string
  timer?: Timer
  recordedMs: number
  open: () => void
  complete: () => void
  copy: () => void
  showPlanned: () => void
}) {
  const canEdit = useEditing()
  const current = data.timer?.activity
  const paused = timer && timer.intervals.at(-1)?.[1] !== null
  const running = timer && !paused
  // Previous days of a running timer are already in the journal.
  const totalMs = recordedMs + (timer ? intervalTime(timer.intervals, Date.now()) : 0)
  return (
    <div className="entry task-row">
      <span className="task-row-icon symbol" style={{ color: t.color || 'var(--accent)' }}>
        <Mark item={{ ...t, icon: t.icon ?? 'Check' }} size={19} />
      </span>
      <div className="min-w-0 grow">
        <button className="w-full text-left" onClick={open}>
          <b>{t.title}</b>
          {timer && (
            <small className={'task-row-timer ' + (running ? 'text-accent' : 'task-row-paused')}>
              {running ? <CirclePlay size={15} /> : <CirclePause size={15} />}{' '}
              {running ? 'Таймер идёт' : 'На паузе'}
            </small>
          )}
          {(timer || totalMs > 0) && (
            <small className="tabular-nums">Всего {timerClock(Math.floor(totalMs / 1000))}</small>
          )}
          {t.project && (
            <small className="task-row-project">
              <Folder size={14} />
              <span>
                {(!project && data.projects.find((p) => p.id === t.project)?.name) || 'Проект'} · №{' '}
                {t.rank}
              </span>
            </small>
          )}
          {data.tasks.some((x) => x.id === t.parent) && (
            <small>Основная задача · {data.tasks.find((x) => x.id === t.parent)?.title}</small>
          )}
          <span className="task-row-metadata">
            <span
              className={
                'task-row-importance importance-label importance-' + t.importance.toLowerCase()
              }
            >
              {importanceLabels[t.importance]}
            </span>
            <span>{t.requirement}</span>
            {timerLabel(t) && (
              <span>
                <Clock size={14} />
                {timerLabel(t)}
              </span>
            )}
            {t.due && (
              <span>
                <Calendar size={14} />
                {t.due}
              </span>
            )}
          </span>
          <small>{executionLabels[t.mode]}</small>
        </button>
        {t.repeat && <TaskRepeats task={t} data={data} showPlanned={showPlanned} />}
        {t.status === 'Готово' ? (
          <CompletedTaskActions
            data={completeData(data)}
            task={t}
            copy={copy}
            returned={showPlanned}
          />
        ) : (
          <button
            className="link mt-1"
            disabled={!canEdit || !!reason}
            aria-label={'Завершить досрочно ' + t.title}
            aria-description={reason}
            aria-haspopup="dialog"
            onClick={complete}
          >
            {reason ? <LockKeyhole size={14} /> : <Flag size={14} />} Завершить досрочно
          </button>
        )}
        {t.status !== 'Готово' && reason && <small>{reason}</small>}
      </div>
      {running ? (
        <button
          className="round shrink-0 text-accent"
          aria-label={'Остановить ' + t.title}
          onClick={stop}
        >
          <Square />
        </button>
      ) : (
        choice && (
          <button
            className="round shrink-0"
            aria-label={
              (paused ? 'Продолжить ' : current ? 'Переключиться на ' : 'Начать ') + t.title
            }
            disabled={!hasOpenDay(data)}
            onClick={() => start(choice)}
          >
            {current && current.taskId !== t.id ? <ArrowRightLeft /> : <Play />}
          </button>
        )
      )}
    </div>
  )
}
