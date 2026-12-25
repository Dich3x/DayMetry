import { Switcher, FinishForm, SessionForm, useTimer } from '@/widgets/session'
import { Today } from '@/pages/today'
import { Navigation, Theme, pages } from './Navigation'
import { Modal } from '../shared/ui/Modal'
import { Plus } from 'lucide-react'
import { SyncPanel, useSync } from '@/features/sync'
import { lazy, Suspense, useState, useEffect } from 'react'
import { Preferences } from '@/features/recommendations'
import { Tasks } from '@/pages/tasks'
import { DayForm, Schedule } from '@/widgets/day'
import { today, type Template, update, useJournal, type Journal, type Entry } from '@/entities/journal'
import { Metrics } from '@/pages/metrics'
import { Builder } from '@/pages/templates'
import { Survey, commitSurvey } from '@/features/check-in'
import { Link, useLocation, Navigate } from 'react-router-dom'
import { Backup } from '@/features/backup'
import { Timeline } from '@/widgets/dashboard'
const Analytics = lazy(() => import('@/pages/analytics'))

const Calendar = lazy(() => import('@/pages/calendar'))
const Projects = lazy(() => import('@/pages/projects'))
const Catalog = lazy(() => import('@/pages/activities'))

declare const __BUILD_SHA__: string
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
  const run = (t: Template) => {
    setForm(t)
    open(t.name)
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
      <SyncPanel data={data} />
    </div>
  )
  return (
    <>
      <Navigation />
      <main>
        <header className="flex items-center justify-between">
          <div className="page-title">
            <h1>{page[1]}</h1>
            <span>{date}</span>
          </div>
          {(data.catalog.length > 0 || data.tasks.length > 0) && (
            <button className="secondary" onClick={() => edit()}>
              <Plus size={18} />
              Записать<span className="hidden sm:inline">результат</span>
            </button>
          )}
        </header>
        {active && path !== '/' && (
          <Link className="link mb-4" to="/">
            {active.title} · {Math.floor(timer.seconds / 60)} мин · К таймеру
          </Link>
        )}
        {path === '/' && (
          <Today data={data} entries={entries} timer={timer} edit={edit} open={open} run={run} />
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
        {path === '/metrics' && <Metrics data={data} run={run} />}
        {path === '/templates' && <Builder data={data} run={run} />}
        {path === '/projects' && <Projects data={data} start={start} />}
        {path === '/tasks' && <Tasks data={data} start={start} />}
        {path === '/settings' && settings}
      </main>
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
          <Switcher data={data} start={start} />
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
