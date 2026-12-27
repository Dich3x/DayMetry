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
  ['/activities', 'Деятельность', Pulse],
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
        {modes}
        <nav>{nav.slice(0, -1)}</nav>
        <nav className="mt-auto">{nav.at(-1)}</nav>
      </aside>
      <nav className="mobile">
        {nav.filter((_, i) => mobile.has(pages[i][0]))}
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
          <nav>{nav.filter((_, i) => !mobile.has(pages[i][0]))}</nav>
        </Modal>
      )}
    </>
  )
}
