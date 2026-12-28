import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRightLeft,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  CirclePlay,
  Flag,
  LockKeyhole,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react'
import { TaskEditor } from '@/features/edit-task'
import { MultiSelect } from '@/shared/ui/MultiSelect'
import { Mark } from '@/shared/ui/AppearancePicker'
import { useEditing } from '@/shared/lib/editing'
import { Modal } from '@/shared/ui/Modal'
import {
  type Journal,
  type Activity,
  type Task,
  type Timer,
  taskRequirement,
  requiredWork,
  completionReason,
  reopenTask,
  blocked,
  activityFor,
  update,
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

const lists = [
  {
    status: 'В планах',
    title: 'Не начаты',
    icon: CircleDashed,
    color: 'text-[var(--muted)]',
    empty: 'Нет новых задач',
  },
  {
    status: 'В работе',
    title: 'В работе',
    icon: CirclePlay,
    color: 'text-accent',
    empty: 'Задачи появятся здесь после запуска таймера.',
  },
  {
    status: 'Готово',
    title: 'Завершены',
    icon: CircleCheck,
    color: 'text-emerald-600',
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
  const [editing, edit] = useState<Task | 'new'>()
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
  const totals = useMemo(() => recordedTaskTimes(data.entries), [data.entries])
  const required = useMemo(() => requiredWork(data.tasks), [data.tasks])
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
          <button className="primary" onClick={() => edit('new')}>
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
              label="Тип задачи"
              options={taskRequirement.options.map((id) => ({ id, label: id }))}
              values={requirements}
              change={filterRequirements}
            />
            <MultiSelect
              label="Статус"
              options={lists.map((list) => ({ id: list.status, label: list.title }))}
              values={status}
              change={filterStatus}
            />
          </div>
        </details>
      )}
      <div
        className={
          'grid items-start gap-4 ' +
          (visibleLists.length === 3
            ? 'min-[1200px]:grid-cols-3'
            : visibleLists.length === 2
              ? 'md:grid-cols-2'
              : '')
        }
      >
        {visibleLists.map(({ status: id, title, icon: Icon, color, empty }) => {
          const items = rows.filter((t) => t.status === id)
          const expanded = !collapsed.includes(id)
          return (
            <section key={id} aria-label={title} className="panel min-w-0 px-4 pb-4">
              <h3>
                <button
                  type="button"
                  aria-expanded={expanded}
                  className="flex w-full items-center gap-2 pt-4 text-left"
                  onClick={() =>
                    setCollapsed(expanded ? [...collapsed, id] : collapsed.filter((x) => x !== id))
                  }
                >
                  <Icon size={18} className={color} />
                  {title}
                  <span className="rounded-full bg-[var(--bg)] px-2 py-0.5 text-xs tabular-nums">
                    {items.length}
                  </span>
                  <ChevronDown
                    size={16}
                    className={'ml-auto text-[var(--muted)] ' + (expanded ? '' : '-rotate-90')}
                  />
                </button>
              </h3>
              {expanded && !items.length && (
                <small className="mt-3">
                  {projects.length || modes.length || importance.length || requirements.length
                    ? 'Нет подходящих задач.'
                    : empty}
                </small>
              )}
              {expanded &&
                items.map((t) => (
                  <TaskRow
                    key={t.id}
                    data={data}
                    project={project}
                    start={start}
                    stop={stop}
                    task={t}
                    timer={timers.get(t.id)}
                    recordedMs={totals.get(t.id) ?? 0}
                    reason={completionReason(required.parents.get(t.id))}
                    complete={() => setFinishing(t.id)}
                    open={() => (canEdit ? edit(t) : select(t.id))}
                  />
                ))}
            </section>
          )
        })}
      </div>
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
                details.importance,
                details.mode,
                timerLabel(details),
              ]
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

function TaskRow({
  data,
  project,
  start,
  stop,
  task: t,
  reason,
  timer,
  recordedMs,
  open,
  complete,
}: TaskListProps & {
  task: Task
  reason?: string
  timer?: Timer
  recordedMs: number
  open: () => void
  complete: () => void
}) {
  const canEdit = useEditing()
  const current = data.timer?.activity
  const [error, warn] = useState('')
  const paused = timer && timer.intervals.at(-1)?.[1] !== null
  const running = timer && !paused
  // Previous days of a running timer are already in the journal.
  const totalMs = recordedMs + (timer ? intervalTime(timer.intervals, Date.now()) : 0)
  return (
    <div className="entry">
      {t.icon !== 'Check' && <Mark item={t} />}
      <div className="min-w-0 grow">
        <button className="w-full text-left" onClick={open}>
          <b>{t.title}</b>
          {timer && (
            <small className={running ? 'text-accent' : ''}>
              {running ? 'Таймер идёт' : 'На паузе'}
            </small>
          )}
          {(timer || totalMs > 0) && (
            <small className="tabular-nums">Всего {timerClock(Math.floor(totalMs / 1000))}</small>
          )}
          <small>
            {[
              t.mode,
              t.importance,
              t.requirement,
              !project && data.projects.find((p) => p.id === t.project)?.name,
              t.project ? '№ ' + t.rank : '',
              data.tasks.find((x) => x.id === t.parent)?.title,
              timerLabel(t),
              t.due,
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </button>
        {t.status === 'Готово' ? (
          <button
            className="link mt-1"
            disabled={!canEdit}
            aria-label={'Вернуть ' + t.title}
            onClick={async () => {
              let problem: string | undefined
              await update((d) => {
                problem = reopenTask(d, t.id)
              })
              warn(problem ?? '')
            }}
          >
            <RotateCcw size={14} /> Вернуть
          </button>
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
        {error && <small role="alert">{error}</small>}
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
        !blocked(data, t) && (
          <button
            className="round shrink-0"
            aria-label={(paused ? 'Продолжить ' : current ? 'Переключиться на ' : 'Начать ') + t.title}
            disabled={!hasOpenDay(data)}
            onClick={() => start(activityFor(data, t))}
          >
            {current && current.taskId !== t.id ? <ArrowRightLeft /> : <Play />}
          </button>
        )
      )}
    </div>
  )
}
