import { Hint } from '@/shared/ui/Hint'
import { useEffect, useMemo, useState } from 'react'
import { GitCommitHorizontal, RotateCcw, HardDrive } from 'lucide-react'
import { Modal } from '@/shared/ui/Modal'
import { useEditing } from '@/shared/lib/editing'
import {
  branchNames,
  branches,
  projectState,
  describe,
  differences,
  replay,
  useRevisions,
  createCommit,
  previewRestore,
  restoreVersion,
  attachments,
  type Branch,
  type Revision,
  type State,
  type Journal,
  type Patch,
} from '@/entities/journal'
import { Backup } from './Backup'
import './history.css'

const fields: Record<string, string> = {
  days: 'Дни',
  entries: 'Записи',
  observations: 'Замеры',
  taskProgress: 'Прогресс задач',
  projectProgress: 'Прогресс проектов',
  planProgress: 'Прогресс планов',
  forms: 'Опросы',
  timer: 'Таймер задачи',
  activityTimer: 'Таймер занятия',
  pausedTimers: 'Таймеры на паузе',
  pending: 'Ожидающие опросы',
  projects: 'Проекты',
  tasks: 'Задачи',
  catalog: 'Занятия',
  customGroups: 'Группы',
  plans: 'Планы',
  goals: 'Цели',
  templates: 'Наборы метрик',
  projectPages: 'Страницы',
  files: 'Вложения',
  theme: 'Тема',
  defaultPrivate: 'Приватность',
  autoEnd: 'Отбой',
  timeZone: 'Часовой пояс',
  morning: 'Утро',
  evening: 'Вечер',
  weights: 'Веса',
  available: 'Свободное время',
  signals: 'Показатели',
  name: 'Название',
  title: 'Название',
  status: 'Статус',
  state: 'Состояние',
  hidden: 'Скрыто',
  private: 'Приватное',
  blocks: 'Блоки',
  text: 'Текст',
  duration: 'Длительность',
  note: 'Заметка',
  repeat: 'Повторение',
  habit: 'Привычка',
  startsOn: 'День старта',
  startFrom: 'Начать не раньше',
  startUntil: 'Начать не позже',
  slotTime: 'Время повтора',
  repeatOf: 'Исходная задача',
  minutes: 'Минуты',
  rank: 'Приоритет',
  dependencies: 'Зависимости',
}
function label(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'да' : 'нет'
  if (value && typeof value === 'object') {
    const r = value as Record<string, unknown>
    return String(
      r.name ??
        r.title ??
        (r.activity as { title?: string })?.title ??
        r.date ??
        r.text ??
        r.id ??
        JSON.stringify(value),
    ).slice(0, 120)
  }
  return value == null ? '—' : String(value).slice(0, 120)
}
function Changes({
  changes,
  old,
  expanded = false,
}: {
  changes: Patch[]
  old?: State
  expanded?: boolean
}) {
  const [limit, more] = useState(30)
  if (!changes.length) return <small>Новых изменений нет</small>
  return (
    <details className="version-changes" open={expanded || undefined}>
      <summary>{describe(changes)}</summary>
      {changes.slice(0, limit).map(({ path, op, value }, i) => {
        const previous = path.reduce<unknown>(
          (a, k) => (a && typeof a === 'object' ? (a as State)[k] : undefined),
          old,
        )
        return (
          <div key={i}>
            <b>
              {op === 'add' ? '+' : op === 'remove' ? '−' : '~'}{' '}
              {path.map((k) => (typeof k === 'number' ? '№' + (k + 1) : (fields[k] ?? k))).join(' / ')}
            </b>
            <small>
              {op !== 'add' && label(previous)}
              {op === 'change' ? ' → ' : ''}
              {op !== 'remove' && label(value)}
            </small>
          </div>
        )
      })}
      {limit < changes.length && (
        <button className="link" onClick={() => more(limit + 50)}>
          Показать ещё
        </button>
      )}
    </details>
  )
}
function RevisionRow({ row, rows, open }: { row: Revision; rows: Revision[]; open: () => void }) {
  const editing = useEditing()
  const [expanded, toggle] = useState(false)
  return (
    <article className="revision">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3>{row.title}</h3>
        {editing && (
          <button className="link" aria-label={'Восстановить ' + row.title} onClick={open}>
            <RotateCcw size={15} />
            Восстановить
          </button>
        )}
      </div>
      <small>
        №{row.seq} · {new Date(row.at).toLocaleString('ru')}
        {row.snapshot ? ' · полный снимок' : ''}
      </small>
      {row.description && <p className="whitespace-pre-wrap">{row.description}</p>}
      {row.changes.length > 0 &&
        (expanded ? (
          <Changes expanded changes={row.changes} old={replay(rows, row.branch, row.seq! - 1)} />
        ) : (
          <button className="link text-xs" onClick={() => toggle(true)}>
            {describe(row.changes)} →
          </button>
        ))}
    </article>
  )
}
function DiskUsage({ count }: { count: number }) {
  const [space, set] = useState<StorageEstimate>()
  useEffect(() => {
    void navigator.storage
      ?.estimate?.()
      .then(set)
      .catch(() => {})
  }, [count])
  if (!space?.quota) return null
  const used = space.usage ?? 0
  const percent = (used / space.quota) * 100
  const mb = (n: number) => (n / 1048576).toLocaleString('ru', { maximumFractionDigits: 1 }) + ' МБ'
  return (
    <div className="space-info">
      <HardDrive size={17} />
      <small>
        Хранилище сайта · {mb(used)} из {mb(space.quota)}
      </small>
      <progress aria-label="Использовано места" value={percent} max={100} />
      {percent > 85 && <p role="alert">Заканчивается место. Скачайте резервную копию.</p>}
    </div>
  )
}
export function VersionHistory({ data }: { data: Journal }) {
  const rows = useRevisions()
  const [branch, pick] = useState<Branch>('journal')
  const [limit, more] = useState(25)
  const [manual, compose] = useState(false),
    [both, pair] = useState(false)
  const [choice, choose] = useState<{ row: Revision; source: Journal }>()
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [note, info] = useState('')
  const editing = useEditing()
  const pending = useMemo(() => {
    const old = replay(rows ?? [], branch) ?? projectState(data, branch)
    const state = projectState(data, branch)
    // File metadata is already represented by blocks. Digests live only in saved snapshots.
    delete old.files
    delete state.files
    return { old, changes: differences(old, state) }
  }, [data, branch, rows])
  const versions = rows?.filter((r) => r.branch === branch).reverse() ?? []
  function close() {
    if (!busy) {
      compose(false)
      choose(undefined)
      warn('')
      pair(false)
    }
  }
  async function run(action: () => Promise<void>, message: string) {
    if (busy) return
    wait(true)
    warn('')
    info('')
    try {
      await action()
      close()
      info(message)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Не удалось сохранить данные. Проверьте свободное место.')
    } finally {
      wait(false)
    }
  }
  let preview,
    problem = ''
  if (choice && rows)
    try {
      preview = previewRestore(choice.source, rows, choice.row, both)
    } catch (e) {
      problem = (e as Error).message
    }
  const alert = error && <p role="alert">{error}</p>
  return (
    <div className="stack">
      <section className="panel box stack">
        <div className="tabs" role="group" aria-label="Ветки журнала">
          {branches.map((key) => (
            <button
              key={key}
              aria-pressed={key === branch}
              onClick={() => {
                pick(key)
                more(25)
                info('')
              }}
            >
              {branchNames[key]}
            </button>
          ))}
        </div>
        <div className="working-tree">
          <div className="flex flex-wrap gap-3 justify-between items-center">
            <h2>Текущие изменения</h2>
            {editing && (
              <button className="primary" onClick={() => compose(true)}>
                <GitCommitHorizontal size={18} /> Сохранить версию
              </button>
            )}
          </div>
          {rows && <Changes {...pending} />}
          <Hint short="Изменения сохраняются сразу; версии создаются автоматически." detailed="Изменения сохраняются сразу. В конце дня и перед восстановлением или импортом приложение фиксирует версии автоматически." />
        </div>
        {note && <p role="status">{note}</p>}
        <div>
          <h2>История · {versions.length}</h2>
          {!versions.length && <p>Пока нет сохранённых версий.</p>}
          <div className="revision-list">
            {versions.slice(0, limit).map((row) => (
              <RevisionRow
                key={row.seq}
                row={row}
                rows={rows!}
                open={() => choose({ row, source: data })}
              />
            ))}
          </div>
          {versions.length > limit && (
            <button className="link" onClick={() => more(limit + 25)}>
              Ещё версии
            </button>
          )}
        </div>
        <DiskUsage count={rows?.length ?? 0} />
      </section>
      <Backup data={data} advanced />
      {manual && (
        <Modal title="Сохранить версию" close={close}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              const form = new FormData(e.currentTarget)
              void run(
                () =>
                  createCommit(
                    String(form.get('title')),
                    String(form.get('description')),
                    both ? [...branches] : [branch],
                  ),
                'Версия сохранена.',
              )
            }}
          >
            <label>
              Название версии
              <input name="title" autoFocus required maxLength={150} />
            </label>
            <label>
              Описание
              <textarea rows={3} name="description" maxLength={4000} />
            </label>
            <label>
              Разделы для сохранения
              <select value={both ? 'both' : branch} onChange={(e) => pair(e.target.value === 'both')}>
                <option value={branch}>{branchNames[branch]}</option>
                <option value="both">Оба раздела</option>
              </select>
            </label>
            {alert}
            <button disabled={busy} className="primary">
              Сохранить
            </button>
          </form>
        </Modal>
      )}
      {choice && (
        <Modal title="Восстановить версию?" close={close}>
          <div className="stack">
            <b>
              {choice.row.title} · №{choice.row.seq}
            </b>
            <label>
              Что восстановить
              <select value={both ? 'both' : branch} onChange={(e) => pair(e.target.value === 'both')}>
                <option value={branch}>{branchNames[branch]}</option>
                <option value="both">Оба раздела на этот момент</option>
              </select>
            </label>
            {preview && (
              <>
                <p>
                  Проектов — {preview.next.projects.length}, задач — {preview.next.tasks.length}, записей
                  — {preview.next.entries.length}, замеров — {preview.next.observations.length}.
                </p>
                {preview.files && (
                  <small>
                    Недоступных вложений —{' '}
                    {attachments(preview.next.projectPages).length - Object.keys(preview.files).length}
                  </small>
                )}
                <Changes
                  changes={differences(
                    JSON.parse(JSON.stringify(choice.source)),
                    JSON.parse(JSON.stringify(preview.next)),
                  )}
                  old={choice.source}
                />
                <p>
                  Текущее состояние сохранится отдельной версией. Восстановление можно отменить через
                  историю.
                </p>
                {(both || branch === 'journal') && <small>Таймер из снимка будет на паузе.</small>}
              </>
            )}
            {problem && <p role="alert">{problem}</p>}
            {alert}
            <button
              className="primary"
              disabled={!preview || busy}
              onClick={() =>
                run(
                  () => restoreVersion(choice.source, choice.row, both),
                  'Восстановление сохранено новой версией.',
                )
              }
            >
              Подтвердить восстановление
            </button>
            <button className="secondary" disabled={busy} onClick={close}>
              Отмена
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
