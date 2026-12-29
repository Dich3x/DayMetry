import {
  VisibilityActions,
  completeData,
  removeActivity,
  sameActivity,
  unfinished,
  memberships,
  matchesGroups,
  timeLabel,
  TimeFields,
  readTimeLimits,
  latest,
  assignedForms,
  update,
  type Journal,
  type Activity,
} from '@/entities/journal'
import { GroupForm } from './GroupForm'
import { useEditing } from '@/shared/lib/editing'
import { AppearancePicker, Mark } from '@/shared/ui/AppearancePicker'
import { toggleOption } from '@/shared/ui/MultiSelect'
import { readAppearance } from '@/shared/lib/appearance'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { SymbolIcon } from '@/widgets/dashboard'
import './catalog.css'
import { Hint } from '@/shared/ui/Hint'

export default function Catalog({ data }: { data: Journal }) {
  const [params, setParams] = useSearchParams()
  const [draft, set] = useState<Activity>()
  const editing = useEditing()
  const creating = editing && params.has('new')
  const [group, select] = useState<string[]>([])
  const [groupDraft, editGroup] = useState<string>()
  const [primary, setPrimary] = useState('')
  const [additional, setAdditional] = useState<string[]>([])
  const [selected, pick] = useState<string[]>([])
  const [error, warn] = useState('')
  const all = data.customGroups
  const groups = completeData(data).customGroups
  const forms = latest(data.templates)
  const list = data.catalog.filter((a) => matchesGroups(a, group))
  function edit(a: Activity) {
    set(a)
    setPrimary(a.group)
    setAdditional(a.extraGroups?.map((g) => g.id) ?? [])
    pick(assignedForms(forms, a).map((t) => t.id))
  }
  if (editing && groupDraft !== undefined)
    return (
      <GroupForm
        data={data}
        groupId={groupDraft}
        done={(id) => {
          editGroup(undefined)
          if (id) select([id])
          else if (id === null) select(group.filter((key) => key !== groupDraft))
        }}
      />
    )
  function close() {
    set(undefined)
    setPrimary('')
    setAdditional([])
    pick([])
    warn('')
    if (creating) setParams({}, { replace: true })
  }
  if (editing && (draft || creating))
    return (
      <form
        data-editor
        className="panel box stack mt-5 catalog-editor"
        onSubmit={async (e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const title = String(fd.get('title')).trim()
          const group = String(fd.get('group'))
          if (
            !title ||
            completeData(data).catalog.some((a) => a.title === title && a.title !== draft?.title)
          )
            return warn('Введите уникальное название')
          const a: Activity = {
            icon: 'Sun',
            ...draft,
            id: draft?.id ?? crypto.randomUUID(),
            ...readAppearance(fd),
            extraGroups: additional
              .filter((id) => group && id !== group && groups[id])
              .map((id) => ({ id, name: groups[id].name })),
            title,
            group,
            subject: String(fd.get('subject')),
            groupName: groups[group]?.name,
            groupColor: groups[group]?.color,
            ...readTimeLimits(fd),
            template: selected[0],
            extraTemplates: selected.length > 1 ? selected.slice(1) : undefined,
          }
          let stale = false
          await update((d) => {
            if (assignedForms(d.templates, a).length !== selected.length) {
              stale = true
              return
            }
            const i = d.catalog.findIndex((x) => x.id === draft?.id)
            if ((draft && i < 0) || d.catalog.some((x) => x.title === title && x.id !== a.id))
              throw Error('Каталог изменился')
            if (!draft || i < 0) d.catalog.push(a)
            else {
              d.catalog[i] = a
              if (title !== draft.title) {
                for (const timer of unfinished(d))
                  if (sameActivity(timer.activity, draft)) timer.activity.title = title
                for (const item of [...d.projects, ...d.tasks])
                  if (item.activity === draft.title) item.activity = title
                for (const plan of d.plans)
                  if (!plan.habit && !plan.task && plan.name === draft.title) plan.name = title
                for (const goal of d.goals) if (goal.target === draft.title) goal.target = title
              }
            }
          })
          if (stale) return warn('Набор удалён. Откройте занятие заново.')
          close()
          select([])
        }}
      >
        {draft && (
          <VisibilityActions
            data={data}
            target={{ kind: 'activity', id: draft.id! }}
            done={() => {
              close()
              select([])
            }}
          />
        )}
        <h2>{draft?.title || 'Новое занятие'}</h2>
        <h3 className="catalog-section-name">Основная информация</h3>
        <label>
          Название
          <input name="title" defaultValue={draft?.title} required />
        </label>
        <label>
          Основная группа
          <select name="group" value={primary} onChange={(e) => setPrimary(e.target.value)}>
            <option value="">Без группы</option>
            {primary && !all[primary] && <option value={primary}>Скрытая группа</option>}
            {Object.entries(all).map(([k, g]) => (
              <option key={k} value={k}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        {primary && Object.keys(all).length > 1 && (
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
            <Hint
              short="Фильтры и цели учитывают все группы."
              detailed="Фильтры и цели учитывают все группы. Диаграмма относит время к основной группе один раз, чтобы не удваивать длительность."
            />
          </fieldset>
        )}
        <h3 className="catalog-section-name">Оформление</h3>
        <AppearancePicker
          value={{ ...draft, color: draft?.color ?? all[primary]?.color }}
          fallback="Sun"
        />
        <label>
          Направление
          <input name="subject" defaultValue={draft?.subject} />
        </label>
        <h3 className="catalog-section-name">Время и опрос</h3>
        <TimeFields initial={draft} max={1440} />
        <fieldset className="stack">
          <legend>Опрос после занятия</legend>
          <small>{selected.length ? 'Выбрано наборов · ' + selected.length : 'Без опроса'}</small>
          <Hint
            short="Можно выбрать несколько наборов."
            detailed="Можно выбрать несколько наборов. После занятия они откроются по очереди в порядке выбора."
          />
          {forms.map((t) => {
            const index = selected.indexOf(t.id)
            return (
              <label className="grid grid-cols-[auto_1fr] items-start gap-3 cursor-pointer" key={t.id}>
                <input
                  type="checkbox"
                  className="shrink-0 mt-1"
                  checked={index >= 0}
                  aria-label={t.name}
                  onChange={() => pick(toggleOption(selected, t.id))}
                />
                <span>
                  {index >= 0 && index + 1 + '. '}
                  {t.name}
                  <small>{t.fields.map((f) => f.name).join(' · ')}</small>
                </span>
              </label>
            )
          })}
          {!forms.length && <small>Сначала добавьте набор в разделе «Шаблоны» или «Метрики».</small>}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Сохранить занятие</button>
        <button type="button" onClick={close}>
          Отмена
        </button>
        {draft && (
          <button
            className="danger"
            type="button"
            onClick={async () => {
              if (
                !confirm(
                  'Удалить занятие «' +
                    draft.title +
                    '» из каталога? Его планы и цели будут удалены. Проекты, задачи, записи и таймер сохранятся.',
                )
              )
                return
              await update((d) => removeActivity(d, draft.title))
              close()
            }}
          >
            Удалить занятие
          </button>
        )}
      </form>
    )
  return (
    <section className="panel box stack mt-5 catalog-panel" aria-label="Каталог занятий">
      <div className="heading">
        <h2>Каталог занятий</h2>
        {editing && (
          <button
            className="link"
            onClick={() => {
              setPrimary(group[0] ?? '')
              setParams({ new: '1' })
            }}
          >
            + Занятие
          </button>
        )}
      </div>
      <h3 className="catalog-section-name">Группы занятий</h3>
      <Hint
        short="Группы объединяют занятия."
        detailed="Группы объединяют занятия по смыслу. Выберите группу, чтобы увидеть относящиеся к ней занятия, например Учёба → Чтение."
      />
      <div className="flex flex-wrap gap-2 catalog-groups">
        {Object.keys(all).length > 0 && (
          <button className={!group.length ? 'primary' : 'secondary'} onClick={() => select([])}>
            Все
          </button>
        )}
        {Object.entries(all).map(([key, g]) => (
          <div className="group-filter" key={key}>
            <button
              className={group.includes(key) ? 'primary' : 'secondary'}
              aria-pressed={group.includes(key)}
              onClick={() => select(toggleOption(group, key))}
            >
              <Mark item={g} />
              {g.name}
            </button>
            {editing && (
              <button
                className="edit-group"
                aria-label={'Изменить группу ' + g.name}
                onClick={() => editGroup(key)}
              >
                <Pencil size={15} />
              </button>
            )}
          </div>
        ))}
        {editing && (
          <button className="link" onClick={() => editGroup('')}>
            + Группа
          </button>
        )}
      </div>
      <div className="catalog-list">
        <h3 className="catalog-section-name">Занятия</h3>
        {!list.length && (
          <p>{data.catalog.length ? 'В этой группе нет занятий.' : 'Занятий пока нет.'}</p>
        )}
        {list.map((a) => (
          <div key={a.title} className="entry catalog-entry">
            <span className="catalog-icon">
              <SymbolIcon item={a} />
            </span>
            <div className="grow">
              <b>{a.title}</b>
              <small>
                <span className="catalog-memberships">
                  {memberships(a)
                    .filter((g) => !groups[g.id]?.hidden)
                    .map((g) => (
                      <span className="catalog-membership" key={g.id}>
                        {g.name}
                      </span>
                    ))}
                </span>
                {timeLabel(a)}
                {assignedForms(forms, a).map((t) => ' · ' + t.name)}
              </small>
            </div>
            {editing && (
              <button
                className="round"
                aria-label={'Изменить ' + a.title}
                onClick={() => {
                  edit(a)
                }}
              >
                <Pencil />
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
