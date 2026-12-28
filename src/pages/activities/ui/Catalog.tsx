import {
  VisibilityActions,
  completeData,
  task,
  removeActivity,
  sameActivity,
  hasOpenDay,
  unfinished,
  memberships,
  matchesGroups,
  timeLabel,
  TimeFields,
  readTimeLimits,
  latest,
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
import { Pencil, Play } from 'lucide-react'
import { SymbolIcon } from '@/widgets/dashboard'

export default function Catalog({ data, start }: { data: Journal; start: (a: Activity) => void }) {
  const [params, setParams] = useSearchParams()
  const [draft, set] = useState<Activity>()
  const editing = useEditing()
  const creating = editing && params.has('new')
  const [group, select] = useState<string[]>([])
  const [groupDraft, editGroup] = useState<string>()
  const [primary, setPrimary] = useState('')
  const [additional, setAdditional] = useState<string[]>([])
  const [template, pick] = useState('')
  const [error, warn] = useState('')
  const all = data.customGroups
  const groups = completeData(data).customGroups
  const forms = latest(data.templates)
  const list = data.catalog.filter((a) => matchesGroups(a, group))
  function edit(a: Activity) {
    set(a)
    setPrimary(a.group)
    setAdditional(a.extraGroups?.map((g) => g.id) ?? [])
    pick(a.template ?? '')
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
    pick('')
    warn('')
    if (creating) setParams({}, { replace: true })
  }
  if (editing && (draft || creating))
    return (
      <form
        data-editor
        className="panel box stack mt-5"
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
            importance: task.shape.importance.parse(fd.get('importance')),
            title,
            group,
            subject: String(fd.get('subject')),
            groupName: groups[group]?.name,
            groupColor: groups[group]?.color,
            rest: fd.has('rest'),
            ...readTimeLimits(fd),
            template: template || undefined,
          }
          await update((d) => {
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
            <small className="mt-2">
              Фильтры и цели учитывают все группы. Диаграмма относит время к основной группе один раз.
            </small>
          </fieldset>
        )}
        <AppearancePicker
          value={{ ...draft, color: draft?.color ?? all[primary]?.color }}
          fallback="Sun"
        />
        <label className="choice">
          <input type="checkbox" name="rest" defaultChecked={draft?.rest} />
          Считать отдыхом при подборе рекомендаций
        </label>
        <label>
          Важность среди всех занятий
          <select name="importance" defaultValue={draft?.importance ?? 'P1'}>
            {task.shape.importance.options.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        <label>
          Направление
          <input name="subject" defaultValue={draft?.subject} />
        </label>
        <TimeFields initial={draft} max={1440} />
        <label>
          Опрос после занятия
          <select value={template} onChange={(e) => pick(e.target.value)}>
            <option value="">Без опроса</option>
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
    <section className="panel box stack mt-5">
      <div className="heading">
        <h2>Занятия</h2>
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
      <div className="flex flex-wrap gap-2">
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
      <div>
        {!list.length && (
          <p>{data.catalog.length ? 'В этой группе нет занятий.' : 'Занятий пока нет.'}</p>
        )}
        {list.map((a) => (
          <div key={a.title} className="entry">
            <SymbolIcon item={a} />
            <div className="grow">
              {a.title}
              <small>
                {memberships(a)
                  .filter((g) => !groups[g.id]?.hidden)
                  .map((g) => g.name)
                  .join(' · ')}{' '}
                · {timeLabel(a)}
                {forms.filter((t) => t.id === a.template).map((t) => ' · ' + t.name)}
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
            <button
              className="round"
              aria-label={
                (unfinished(data).some((t) => sameActivity(t.activity, a)) ? 'Продолжить ' : 'Начать ') +
                a.title
              }
              onClick={() => start(a)}
              disabled={!hasOpenDay(data)}
            >
              <Play />
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
