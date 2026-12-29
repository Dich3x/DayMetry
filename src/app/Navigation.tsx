import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Modal } from '../shared/ui/Modal'
import { useEditing } from '@/shared/lib/editing'
import {
  Folders,
  LayoutDashboard,
  Activity as Pulse,
  SquareCheckBig,
  ChartNoAxesCombined,
  CalendarDays,
  Settings,
  ListChecks,
  PanelsTopLeft,
  Ellipsis,
  Eye,
  Pencil,
} from 'lucide-react'
export const pages = [
  ['/', 'Сегодня', LayoutDashboard],
  ['/activities', 'Занятия', Pulse],
  ['/tasks', 'Задачи', SquareCheckBig],
  ['/metrics', 'Метрики', ListChecks],
  ['/templates', 'Шаблоны', PanelsTopLeft],
  ['/calendar', 'Календарь', CalendarDays],
  ['/analytics', 'Аналитика', ChartNoAxesCombined],
  ['/projects', 'Проекты', Folders],
  ['/settings', 'Настройки', Settings],
] as const

export function Navigation({ changeMode }: { changeMode: (editing: boolean) => void }) {
  const editing = useEditing()
  const modes = (
    <div role="group" aria-label="Режим работы" className="mode-switch">
      <button aria-pressed={!editing} onClick={() => changeMode(false)}>
        <Eye size={17} /> Чтение
      </button>
      <button aria-pressed={editing} onClick={() => changeMode(true)}>
        <Pencil size={16} /> Редактирование
      </button>
    </div>
  )
  const [more, set] = useState(false)
  const mobile = new Set<string>(['/', '/tasks', '/calendar'])
  const nav = ([url, label, Icon]: (typeof pages)[number]) => (
    <NavLink key={url} to={url} onClick={() => set(false)}>
      <Icon size={20} />
      {label}
    </NavLink>
  )
  const groups = [
    {
      label: 'Ежедневная работа',
      urls: ['/', '/tasks', '/projects', '/calendar'],
    },
    { label: 'Дневник', urls: ['/activities', '/metrics', '/templates'] },
    { label: 'Отчёты', urls: ['/analytics'] },
  ]
  const groupedNav = (excludeMobile = false) =>
    groups.map(({ label, urls }) => {
      const links = urls.filter((url) => !excludeMobile || !mobile.has(url))
      return links.length ? (
        <div className="nav-group" key={label}>
          <span className="nav-group-label">{label}</span>
          {links.map((url) => nav(pages.find((page) => page[0] === url)!))}
        </div>
      ) : null
    })
  return (
    <>
      <aside>
        <Link className="brand" to="/">
          <img src={import.meta.env.BASE_URL + 'mark.svg'} alt="" width="34" />
          DayMetry
        </Link>
        {modes}
        <nav aria-label="Разделы приложения" className="nav-groups">
          {groupedNav()}
        </nav>
        <nav className="mt-auto nav-settings" aria-label="Настройки">
          {nav(pages[pages.length - 1])}
        </nav>
      </aside>
      <nav className="mobile">
        {pages.filter(([url]) => mobile.has(url)).map(nav)}
        <button
          className="mobile-mode"
          aria-label={editing ? 'Включить режим чтения' : 'Включить режим редактирования'}
          onClick={() => changeMode(!editing)}
        >
          {editing ? <Pencil size={19} /> : <Eye size={20} />}
          {editing ? 'Правка' : 'Чтение'}
        </button>
        <button onClick={() => set(true)}>
          <Ellipsis size={20} />
          Ещё
        </button>
      </nav>
      {more && (
        <Modal close={() => set(false)} title="Ещё">
          {modes}
          <nav aria-label="Другие разделы" className="nav-groups">
            {groupedNav(true)}
            {nav(pages[pages.length - 1])}
          </nav>
        </Modal>
      )}
    </>
  )
}
