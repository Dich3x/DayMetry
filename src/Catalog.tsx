import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, Play } from 'lucide-react'
import { groups, templateOf, duration } from './demo'
import { latest } from './survey'
import { update, type Journal, type Activity } from './db'
import { SymbolIcon } from './Dashboard'

export default function Catalog({ data, start }: { data: Journal; start: (a: Activity) => void }) {
  const navigate = useNavigate()
  const [draft, set] = useState<Activity>()
  const [group, select] = useState('')
  const [template, pick] = useState('')
  const [error, warn] = useState('')
  const all = { ...groups, ...data.customGroups }
  const forms = latest(data.templates)
  const list = data.catalog.filter((a) => !group || a.group === group)
  if (draft)
    return (
      <form
        className="panel box stack mt-5"
        onSubmit={async (e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const title = String(fd.get('title')).trim()
          const group = String(fd.get('group'))
          if (!title || data.catalog.some((a) => a.title === title && a.title !== draft.title))
            return warn('Введите уникальное название')
          const a: Activity = {
            ...draft,
            title,
            group,
            subject: String(fd.get('subject')),
            groupName: all[group].name,
            color: all[group].color,
            minutes: Number(fd.get('minutes')),
            template,
          }
          await update((d) => {
            const i = d.catalog.findIndex((x) => x.title === draft.title)
            if (i < 0) d.catalog.push(a)
            else d.catalog[i] = a
          })
          set(undefined)
          select('')
          warn('')
        }}
      >
        <h2>{draft.title || 'Новое занятие'}</h2>
        <label>
          Название
          <input name="title" defaultValue={draft.title} required />
        </label>
        <label>
          Группа
          <select name="group" defaultValue={draft.group}>
            {Object.entries(all).map(([k, g]) => (
              <option key={k} value={k}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Направление
          <input name="subject" defaultValue={draft.subject} />
        </label>
        <label>
          План, мин
          <input name="minutes" type="number" defaultValue={draft.minutes} min="1" max="1440" required />
        </label>
        <label>
          Опрос после занятия
          <select value={template} onChange={(e) => pick(e.target.value)}>
            {forms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <small>
          {forms
            .find((t) => t.id === template)
            ?.fields.map((f) => f.name)
            .join(' · ')}
        </small>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Сохранить занятие</button>
        <button type="button" onClick={() => set(undefined)}>
          Отмена
        </button>
      </form>
    )
  return (
    <section className="panel box stack mt-5">
      <div className="heading">
        <h2>Занятия</h2>
        <button
          className="link"
          onClick={() => {
            set({ title: '', subject: '', group: group || 'study', icon: 'Sun', minutes: 30 })
            pick('state')
          }}
        >
          + Занятие
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={!group ? 'primary' : 'secondary'} onClick={() => select('')}>
          Все
        </button>
        {Object.entries(all).map(([key, g]) => (
          <button
            key={key}
            className={group === key ? 'primary' : 'secondary'}
            onClick={() => select(key)}
          >
            {g.name}
          </button>
        ))}
        <button
          className="link"
          onClick={async () => {
            const name = prompt('Название группы')?.trim()
            if (name && !Object.values(all).some((g) => g.name === name)) {
              const id = crypto.randomUUID()
              await update((d) => (d.customGroups[id] = { name, color: '#9471de' }))
              select(id)
            }
          }}
        >
          + Группа
        </button>
      </div>
      <div>
        {list.map((a) => (
          <div key={a.title} className="entry">
            <SymbolIcon item={a} />
            <div className="grow">
              {a.title}
              <small>
                {all[a.group]?.name} · {duration(a.minutes)} ·{' '}
                {forms.find((t) => t.id === templateOf(a))?.name}
              </small>
            </div>
            <button
              className="round"
              aria-label={'Изменить ' + a.title}
              onClick={() => {
                set(a)
                pick(templateOf(a))
              }}
            >
              <Pencil />
            </button>
            <button
              className="round"
              aria-label={'Начать ' + a.title}
              onClick={() => {
                start(a)
                navigate('/')
              }}
            >
              <Play />
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
