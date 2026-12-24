import { SyncPanel, useSync } from './SyncPanel'
import { lazy, Suspense } from 'react'
const Analytics = lazy(() => import('./Analytics'))
import { recommendations } from './recommend'
import { Preferences } from './Preferences'
const Calendar = lazy(() => import('./Calendar'))
import { Tasks } from './Tasks'
import { FinishForm, SessionForm, useTimer } from './Sessions'
const Catalog = lazy(() => import('./Catalog'))
import { DayForm, DayStrip, Schedule } from './Day'
import { today } from './day'
import { demo } from './db'
import { Builder, Survey, commitSurvey } from './Surveys'
import { latest, type Template } from './survey'
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, useLocation, Navigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Activity as Pulse,
  SquareCheckBig,
  ChartNoAxesCombined,
  CalendarDays,
  Settings,
  ListChecks,
  Moon,
  Sun,
  Monitor,
  Ellipsis,
  X,
  Plus,
  Info,
} from 'lucide-react'
import { Backup, update, useJournal, mode, type Journal } from './db'
import { Hero, Timeline, Breakdown, StateCards } from './Dashboard'
import { picks, type Entry } from './demo'

declare const __BUILD_SHA__: string
const pages = [
  ['/', 'Сегодня', LayoutDashboard],
  ['/activities', 'Деятельность', Pulse],
  ['/tasks', 'Задачи', SquareCheckBig],
  ['/metrics', 'Метрики', ListChecks],
  ['/calendar', 'Календарь', CalendarDays],
  ['/analytics', 'Аналитика', ChartNoAxesCombined],
  ['/settings', 'Настройки', Settings],
] as const
const themes = [
  ['light', 'Светлая', Sun],
  ['system', 'Системная', Monitor],
  ['dark', 'Тёмная', Moon],
] as const

export function Modal({
  title,
  close,
  children,
  required,
}: {
  required?: boolean
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="p-6">
        <div className="heading mb-5">
          <h2>{title}</h2>
          {!required && (
            <button aria-label="Закрыть" onClick={close}>
              <X size={21} />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}

function Theme() {
  const [theme, set] = useState(localStorage.getItem('theme') || 'system')
  useEffect(() => {
    const sync = () => set(localStorage.getItem('theme') || 'system')
    window.addEventListener('theme-change', sync)
    return () => window.removeEventListener('theme-change', sync)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
    window.dispatchEvent(new Event('theme-change'))
  }, [theme])
  return (
    <div className="themes">
      {themes.map(([key, name, Icon]) => (
        <button
          key={key}
          title={name}
          aria-label={name}
          aria-pressed={key === theme}
          onClick={() => set(key)}
        >
          <Icon size={17} />
        </button>
      ))}
    </div>
  )
}
function Navigation({ showInfo }: { showInfo: () => void }) {
  const [more, set] = useState(false)
  const nav = pages.map(([url, label, Icon]) => (
    <NavLink key={url} to={url} onClick={() => set(false)}>
      <Icon size={20} />
      {label}
    </NavLink>
  ))
  return (
    <>
      <aside>
        <Link className="brand" to="/">
          <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" width="34" />
          DayMetry
        </Link>
        <nav>{nav.slice(0, -1)}</nav>
        <div className="mt-auto">
          <button className="demo" onClick={showInfo}>
            <Info size={16} />
            {mode}
          </button>
          <nav>{nav.at(-1)}</nav>
          <Theme />
        </div>
      </aside>
      <nav className="mobile">
        {nav[0]}
        {nav[2]}
        {nav[4]}
        <button onClick={() => set(true)}>
          <Ellipsis size={20} />
          Ещё
        </button>
      </nav>
      {more && (
        <Modal close={() => set(false)} title="Ещё">
          <nav>
            {nav[1]}
            {nav[3]}
            {nav[5]}
            {nav[6]}
          </nav>
          <button
            className="demo"
            onClick={() => {
              set(false)
              showInfo()
            }}
          >
            {mode}
          </button>
          <Theme />
        </Modal>
      )}
    </>
  )
}

export default function App() {
  const data = useJournal()
  return data ? (
    <Suspense fallback={<p>Открываем…</p>}>
      <JournalApp data={data} />
    </Suspense>
  ) : (
    <p className="p-8">Открываем дневник…</p>
  )
}
function JournalApp({ data }: { data: Journal }) {
  useSync()
  const path = useLocation().pathname
  const page = pages.find((p) => p[0] === path)
  const [modal, open] = useState('')
  const [form, setForm] = useState<Template>()
  const [entry, select] = useState<Entry>()
  const [calendar, setCalendar] = useState(today())

  const { values, catalog: activities } = data
  const entries = data.entries.filter((e) => !e.date || e.date === today())
  const timer = useTimer(data)
  const [, refresh] = useState(0)
  useEffect(() => {
    const id = setInterval(() => refresh((x) => x + 1), 30000)
    return () => clearInterval(id)
  }, [])
  const { active, start } = timer
  useEffect(() => {
    window.scrollTo(0, 0)
    document.title = (page?.[1] || 'Сегодня') + ' · DayMetry'
  }, [page])
  if (!page) return <Navigate to="/" replace />
  const close = () => {
    setForm(undefined)
    open('')
  }
  const edit = (e?: Entry) => {
    select(e)
    open('Записать результат')
  }
  const date = (path === '/calendar' ? new Date(calendar + 'T12:00') : new Date()).toLocaleDateString(
    'ru',
    { weekday: 'long', day: 'numeric', month: 'long' },
  )
  const settings = (
    <div className="stack">
      <section className="panel box stack">
        <h2>Оформление</h2>
        <Theme />
        <small>Сборка {__BUILD_SHA__}</small>
      </section>
      <Preferences data={data} />
      <Schedule data={data} />
      <Backup data={data} />
      {!demo && <SyncPanel data={data} />}
    </div>
  )
  return (
    <>
      <Navigation showInfo={() => open(mode)} />
      <main>
        {demo && path === '/' && (
          <button className="mobile-demo" onClick={() => open(mode)}>
            Демо · Открыть личный дневник
          </button>
        )}
        <header className="flex items-center justify-between">
          <div className="page-title">
            <h1>{page[1]}</h1>
            <span>{date}</span>
          </div>
          <button className="secondary" onClick={() => edit()}>
            <Plus size={18} />
            Записать<span className="hidden sm:inline">результат</span>
          </button>
        </header>
        {active && path !== '/' && (
          <Link className="link mb-4" to="/">
            {active.title} · {Math.floor(timer.seconds / 60)} мин · К таймеру
          </Link>
        )}
        {path === '/' && (
          <>
            {!demo && (
              <DayStrip
                data={data}
                busy={!!active}
                open={() => open(data.days.at(-1)?.end === '' ? 'Завершить день' : 'Начать день')}
              />
            )}
            <Hero
              cards={demo && !data.tasks.length ? picks : recommendations(data, new Date())}
              {...timer}
            />
            {active && (
              <div className="heading mt-3">
                <span role="status">
                  {timer.over ? 'Время вышло · сверх плана ' : 'До цели '}
                  {Math.floor(Math.abs(active.minutes * 60 - timer.seconds) / 60)}:
                  {String(Math.abs(active.minutes * 60 - timer.seconds) % 60).padStart(2, '0')}
                </span>
                <button className="link" onClick={() => timer.select(true)}>
                  Сменить занятие
                </button>
              </div>
            )}
            {!demo && !active && (
              <div className="mt-4">
                <Preferences data={data} />
              </div>
            )}
            <StateCards
              history={demo ? undefined : data.observations}
              values={values}
              edit={() => open('Моё состояние')}
            />
            <div className="columns">
              <Timeline entries={entries} edit={edit} preview />
              <Breakdown entries={entries} />
            </div>
          </>
        )}
        {path === '/calendar' && (
          <Calendar date={calendar} set={setCalendar} data={data} start={start} edit={edit} />
        )}
        {path === '/activities' && <Timeline entries={entries} edit={edit} />}
        {path === '/activities' && <Catalog data={data} start={start} />}
        {path === '/analytics' && (
          <Suspense fallback={<p>Расчёт…</p>}>
            <Analytics data={data} />
          </Suspense>
        )}
        {path === '/metrics' && (
          <Builder
            data={data}
            run={(t) => {
              setForm(t)
              open(t.name)
            }}
          />
        )}
        {path === '/tasks' && <Tasks data={data} start={start} />}
        {path === '/settings' && settings}
      </main>
      {modal && (
        <Modal title={modal} close={close}>
          {!form && ['Начать день', 'Завершить день'].includes(modal) && (
            <DayForm data={data} close={close} />
          )}
          {!form && modal === mode && settings}
          {(form || modal === 'Моё состояние') && (
            <Survey
              form={form ?? latest(data.templates)[0]}
              quick={!form}
              event={modal}
              done={async (o) => {
                await update((d) => commitSurvey(d, o))
                close()
              }}
            />
          )}
          {!form && modal === 'Записать результат' && (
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
        <Modal title="Сменить занятие" close={() => timer.select(false)}>
          <div className="stack">
            {activities.map((a) => (
              <button key={a.title} className="secondary" onClick={() => start(a)}>
                {a.title}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {data.pending && (
        <Modal title="После занятия" close={() => {}} required>
          <FinishForm data={data} />
        </Modal>
      )}
    </>
  )
}
