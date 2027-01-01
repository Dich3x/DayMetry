import {
  TaskPicker,
  EarlyFinish,
  FinishForm,
  SessionForm,
  SessionDetails,
  useTimer,
} from '@/widgets/session'
import { Today } from '@/pages/today'
import { Navigation, pages } from './Navigation'
import { Theme } from './Theme'
import { HintPreferences } from './HintPreferences'
import './settings.css'
import { Hint, HintLevelControls, type HintLevel } from '@/shared/ui/Hint'
import { Modal } from '../shared/ui/Modal'
import { EditingContext } from '@/shared/lib/editing'
import { Plus } from 'lucide-react'
import { SyncPanel, useSync } from '@/features/sync'
import { useMemo, lazy, Suspense, useState, useEffect } from 'react'
import { Tasks } from '@/pages/tasks'
import { DayForm, DayPrompt, DayStrip, Schedule, useDaySchedule } from '@/widgets/day'
import {
  dayEntries,
  visibleJournal,
  HiddenItems,
  today,
  type Template,
  update,
  useJournal,
  type Journal,
  type Entry,
} from '@/entities/journal'
import { Metrics } from '@/pages/metrics'
import { Templates } from '@/pages/templates'
import { Survey, commitSurvey } from '@/features/check-in'
import { Link, useLocation, Navigate } from 'react-router-dom'
import { Backup, ErasePanel, VersionHistory } from '@/features/backup'
import { Timeline } from '@/widgets/dashboard'
const Analytics = lazy(() => import('@/pages/analytics'))

const Calendar = lazy(() => import('@/pages/calendar'))
const Projects = lazy(() => import('@/pages/projects'))
const Catalog = lazy(() => import('@/pages/activities'))

declare const __BUILD_SHA__: string
export default function App() {
  const journal = useJournal()
  return journal ? (
    <Suspense fallback={<p>Открываем…</p>}>
      <HintPreferences existing={journal.existing || localStorage.getItem('theme') !== null}>
        {(hintLevel, changeHintLevel) => (
          <JournalApp key={journal.generation} data={journal.data} hintLevel={hintLevel} changeHintLevel={changeHintLevel} />
        )}
      </HintPreferences>
    </Suspense>
  ) : (
    <p className="p-8">Открываем дневник…</p>
  )
}
function JournalApp({ data: full, hintLevel, changeHintLevel }: {
  data: Journal
  hintLevel: HintLevel
  changeHintLevel: (level: HintLevel) => void
}) {
  useEffect(() => {
    const theme = full.theme ?? 'system'
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [full.theme])
  const data = useMemo(() => visibleJournal(full), [full])
  const [includeHidden, toggleHidden] = useState(false)
  useSync()
  const [editing, setEditing] = useState(() => localStorage.getItem('daymetry-mode') !== 'read')
  const path = useLocation().pathname
  const subpages: Record<string, string> = {
    '/settings/hidden': 'Скрытые данные',
    '/settings/history': 'История изменений',
  }
  const page = pages.find((p) => p[0] === path) ?? (subpages[path] ? [path, subpages[path]] : undefined)
  const [modal, open] = useState('')
  const [form, setForm] = useState<Template>()
  const [entry, select] = useState<Entry>()
  const [calendar, setCalendar] = useState(today())

  const day = today()
  const entries = useMemo(() => dayEntries(data, day), [data, day])
  const { reminder, permission, refresh, offerStart, dismissStart } = useDaySchedule(full)
  const prompt = offerStart && !modal
  const timer = useTimer(data)
  const { active, start } = timer
  const showDay = path === '/' || (timer.locked && ['/projects', '/tasks', '/calendar'].includes(path))
  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = (page?.[1] || 'Сегодня') + ' · DayMetry'
  }, [page])
  if (!page) return <Navigate to="/" replace />
  const close = () => {
    setForm(undefined)
    open('')
  }
  const run = (t: Template) => {
    setForm(t)
    open(t.name)
  }
  const edit = (e?: Entry) => {
    const saved = e && full.entries.find((x) => x.id === e.id)
    select(saved ?? e)
    open(editing && (!e || saved) ? 'Добавить запись' : 'Запись занятия')
  }
  function changeMode(next: boolean) {
    if (editing === next) return
    if (
      !next &&
      document.querySelector('main form[data-editor]') &&
      !confirm('Перейти в режим чтения? Несохранённые изменения в форме будут потеряны.')
    )
      return
    localStorage.setItem('daymetry-mode', next ? 'edit' : 'read')
    setEditing(next)
    close()
  }
  const date = (path === '/calendar' ? new Date(calendar + 'T12:00') : new Date()).toLocaleDateString(
    'ru',
    { weekday: 'long', day: 'numeric', month: 'long' },
  )
  const settings = (
    <div className="settings-page stack">
      <section className="settings-group">
        <h2 className="settings-group-title">Интерфейс</h2>
        <div className="panel box stack">
          <h3>Оформление</h3>
          <Theme theme={full.theme} />
          <HintLevelControls value={hintLevel} change={changeHintLevel} />
        </div>
      </section>
      {editing ? (
        <>
          <section className="settings-group">
            <h2 className="settings-group-title">Ежедневные настройки</h2>
            <Schedule data={data} permission={permission} refresh={refresh} />
          </section>
          <section className="settings-group">
            <h2 className="settings-group-title">Приватность</h2>
            <div className="panel box stack">
              <label>
                Новые проекты и задачи
                <select
                  value={data.defaultPrivate ? 'private' : 'public'}
                  onChange={(e) => {
                    const value = e.target.value === 'private'
                    void update((d) => {
                      d.defaultPrivate = value
                    })
                  }}
                >
                  <option value="public">Публичные</option>
                  <option value="private">Приватные</option>
                </select>
              </label>
              <small>
                Настройка влияет только на новые объекты. Публичные данные попадут в JSON по кнопке
                «Поделиться». Автоматической публикации нет.
              </small>
            </div>
          </section>
        </>
      ) : (
        <p>Включите редактирование, чтобы изменить настройки дневника или восстановить копию.</p>
      )}
      <section className="settings-group">
        <h2 className="settings-group-title">Данные</h2>
        <div className="panel box stack">
          <Link className="settings-link" to="/settings/history">
            <b>История изменений</b>
            <Hint short="Просматривайте предыдущие версии дневника и восстанавливайте данные." detailed="Просматривайте предыдущие версии дневника и восстанавливайте данные. Перед изменениями можно сохранить версию и позже к ней вернуться." />
          </Link>
          <Link className="settings-link" to="/settings/hidden">
            <b>Скрытые данные</b>
            <Hint short="Просмотр связей и возврат объектов в списки." detailed="Просматривайте скрытые задачи, проекты и другие объекты, их связи и при необходимости возвращайте их в списки." />
          </Link>
        </div>
        <Backup data={full} />
      </section>
      {editing && (
        <>
          <section className="settings-group">
            <h2 className="settings-group-title">Подключения</h2>
            <SyncPanel data={full} />
          </section>
          <section className="settings-group settings-danger">
            <h2 className="settings-group-title">Опасные действия</h2>
            <ErasePanel data={full} />
          </section>
        </>
      )}
      <section className="settings-group">
        <h2 className="settings-group-title">О приложении</h2>
        <div className="panel box"><small>Сборка {__BUILD_SHA__}</small></div>
      </section>
    </div>
  )
  return (
    <EditingContext.Provider value={editing}>
      <Navigation changeMode={changeMode} />
      <main key={String(editing)}>
        <header className="flex items-center justify-between">
          <div className="page-title">
            <h1>{page[1]}</h1>
            <span>{date}</span>
          </div>
          {editing && (data.catalog.length > 0 || data.tasks.length > 0) && (
            <button className="secondary record-action" aria-label="Добавить запись" onClick={() => edit()}>
              <Plus size={18} />
              <span>Добавить запись</span>
            </button>
          )}
        </header>
        {!active && timer.completed && (
          <div className="heading mb-4 rounded-xl bg-[var(--tint)] px-4 py-3" role="status">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              Помодоро завершено · {timer.completed}
            </span>
            <button className="link" onClick={timer.dismissCompletion}>
              Скрыть
            </button>
          </div>
        )}
        {active && path !== '/' && (
          <Link className="link mb-4" to="/">
            {active.title}
            {timer.step && ' · ' + timer.step.current.title} · {Math.floor(timer.seconds / 60)} мин · К
            таймеру
          </Link>
        )}
        {!active && data.pausedTimers.length > 0 && path !== '/' && (
          <Link className="link mb-4" to="/">
            На паузе · {data.pausedTimers.length} · К таймерам
          </Link>
        )}
        {!prompt && <DayStrip data={data} open={open} reminder={reminder} showDay={showDay} />}
        {path === '/' && <Today data={data} entries={entries} timer={timer} edit={edit} run={run} />}
        {path === '/calendar' && (
          <Calendar date={calendar} set={setCalendar} data={data} start={start} edit={edit} />
        )}
        {path === '/activities' && <Timeline entries={entries} edit={edit} />}
        {path === '/activities' && <Catalog data={data} />}
        {path === '/analytics' && (
          <Suspense fallback={<p>Расчёт…</p>}>
            <label className="choice mb-4">
              <input
                type="checkbox"
                checked={includeHidden}
                onChange={(e) => toggleHidden(e.target.checked)}
              />
              Учитывать скрытые данные
            </label>
            <Analytics key={String(includeHidden)} data={includeHidden ? full : data} />
          </Suspense>
        )}
        {path === '/metrics' && <Metrics data={data} run={run} />}
        {path === '/templates' && <Templates data={data} />}
        {path === '/projects' && <Projects data={data} start={start} stop={timer.stop} />}
        {path === '/tasks' && <Tasks data={data} start={start} stop={timer.stop} />}
        {path === '/settings' && settings}
        {path.startsWith('/settings/') && (
          <Link className="link mb-4" to="/settings">
            ← Настройки
          </Link>
        )}
        {path === '/settings/history' && <VersionHistory data={full} />}
        {path === '/settings/hidden' && <HiddenItems data={full} />}
      </main>
      {prompt && (
        <DayPrompt
          skip={dismissStart}
          start={() => {
            dismissStart()
            open('Начать день')
          }}
        />
      )}
      {modal && (
        <Modal title={modal} close={close}>
          {!form && ['Начать день', 'Завершить день'].includes(modal) && (
            <DayForm data={data} close={close} />
          )}
          {form && (
            <Survey
              form={form}
              event={modal}
              done={async (o) => {
                await update((d) => commitSurvey(d, o))
                close()
              }}
            />
          )}
          {!form && entry && modal === 'Запись занятия' && (
            <SessionDetails data={data} entry={entry} />
          )}
          {editing && !form && modal === 'Добавить запись' && (
            <SessionForm
              defaultDate={path === '/calendar' ? calendar : today()}
              data={data}
              entry={entry}
              close={close}
            />
          )}
        </Modal>
      )}
      {timer.switching && (
        <Modal title={timer.pickerLabels[timer.switching]} close={() => timer.select(false)}>
          <div className="stack">
            <small>
              {timer.switching === 'task'
                ? 'При смене задачи предыдущая встанет на паузу. Таймер занятия продолжит идти.'
                : 'При смене занятия предыдущее встанет на паузу. Таймер задачи продолжит идти.'}
            </small>
            <TaskPicker data={data} {...timer} />
          </div>
        </Modal>
      )}
      <EarlyFinish timer={timer} />
      {data.pending && (
        <Modal title="После занятия" close={() => {}} required>
          <FinishForm key={JSON.stringify([data.pending.id, data.pending.version])} data={data} />
        </Modal>
      )}
    </EditingContext.Provider>
  )
}
