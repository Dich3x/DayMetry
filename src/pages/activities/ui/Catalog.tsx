import {
  task,
  memberships,
  matchesGroups,
  groups,
  templateOf,
  duration,
  latest,
  update,
  type Journal,
  type Activity,
} from '@/entities/journal'
import { GroupForm } from './GroupForm'
import { AppearancePicker, Mark } from '@/shared/ui/AppearancePicker'
import { toggleOption } from '@/shared/ui/MultiSelect'
import { readAppearance } from '@/shared/lib/appearance'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pencil, Play } from 'lucide-react'
import { SymbolIcon } from '@/widgets/dashboard'

export default function Catalog({ data, start }: { data: Journal; start: (a: Activity) => void }) {
  const navigate = useNavigate()
  const [draft, set] = useState<Activity>()
  const [group, select] = useState<string[]>([])
  const [creatingGroup, createGroup] = useState(false)
  const [primary, setPrimary] = useState('study')
  const [additional, setAdditional] = useState<string[]>([])
  const [template, pick] = useState('')
  const [error, warn] = useState('')
  const all = { ...groups, ...data.customGroups }
  const forms = latest(data.templates)
  const list = data.catalog.filter((a) => matchesGroups(a, group))
  function edit(a: Activity) {
    set(a)
    setPrimary(a.group)
    setAdditional(a.extraGroups?.map((g) => g.id) ?? [])
    pick(templateOf(a))
  }
  if (creatingGroup)
    return (
      <GroupForm
        data={data}
        done={(id) => {
          createGroup(false)
          if (id) select([id])
        }}
      />
    )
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
            ...readAppearance(fd),
            extraGroups: additional
              .filter((id) => id !== group)
              .map((id) => ({ id, name: all[id].name })),
            importance: task.shape.importance.parse(fd.get('importance')),
            title,
            group,
            subject: String(fd.get('subject')),
            groupName: all[group].name,
            groupColor: all[group].color,
            minutes: Number(fd.get('minutes')),
            template,
          }
          await update((d) => {
            const i = d.catalog.findIndex((x) => x.title === draft.title)
            if (i < 0) d.catalog.push(a)
            else {
              d.catalog[i] = a
              if (title !== draft.title) {
                for (const item of [...d.projects, ...d.tasks])
                  if (item.activity === draft.title) item.activity = title
                for (const plan of d.plans)
                  if (!plan.habit && !plan.task && plan.name === draft.title) plan.name = title
                for (const goal of d.goals) if (goal.target === draft.title) goal.target = title
              }
            }
          })
          set(undefined)
          select([])
          warn('')
        }}
      >
        <h2>{draft.title || 'Новое занятие'}</h2>
        <label>
          Название
          <input name="title" defaultValue={draft.title} required />
        </label>
        <label>
          Основная группа
          <select name="group" value={primary} onChange={(e) => setPrimary(e.target.value)}>
            {Object.entries(all).map(([k, g]) => (
              <option key={k} value={k}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Дополнительные группы</legend>
          {Object.entries(all)
            .filter(([id]) => id !== primary)
            .map(([id, g]) => (
              <label key={id} className="choice">
                <input
                  type="checkbox"
                  checked={additional.includes(id)}
                  onChange={() => setAdditional(toggleOption(additional, id))}
                />
                {g.name}
              </label>
            ))}
          <small className="mt-2">
            Фильтры и цели учитывают все группы. Диаграмма относит время к основной группе один раз.
          </small>
        </fieldset>
        <AppearancePicker value={{ ...draft, color: draft.color ?? all[primary]?.color }} />
        <label>
          Важность среди всех занятий
          <select name="importance" defaultValue={draft.importance ?? 'P1'}>
            {task.shape.importance.options.map((i) => (
              <option key={i}>{i}</option>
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
            edit({
              title: '',
              subject: '',
              group: group[0] || 'study',
              icon: all[group[0]]?.icon || 'Sun',
              minutes: 30,
            })
          }}
        >
          + Занятие
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={!group.length ? 'primary' : 'secondary'} onClick={() => select([])}>
          Все
        </button>
        {Object.entries(all).map(([key, g]) => (
          <button
            key={key}
            className={group.includes(key) ? 'primary' : 'secondary'}
            aria-pressed={group.includes(key)}
            onClick={() => select(toggleOption(group, key))}
          >
            <Mark item={g} />
            {g.name}
          </button>
        ))}
        <button className="link" onClick={() => createGroup(true)}>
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
                {memberships(a)
                  .map((g) => g.name)
                  .join(' · ')}{' '}
                · {duration(a.minutes)} · {forms.find((t) => t.id === templateOf(a))?.name}
              </small>
            </div>
            <button
              className="round"
              aria-label={'Изменить ' + a.title}
              onClick={() => {
                edit(a)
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
