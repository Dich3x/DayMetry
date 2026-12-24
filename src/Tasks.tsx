import { useState } from 'react'
import { Play, Pencil, Folder } from 'lucide-react'
import { update, type Journal, type Activity } from './db'
import { task, project, circular, blocked, activityFor, type Task, type Project } from './tasks'

export function TaskLinks({
  data,
  initial,
  change,
}: {
  data: Journal
  initial: Record<string, string>
  change: (value: Record<string, string>) => void
}) {
  if (!data.tasks.length) return null
  return (
    <details>
      <summary>Связанные задачи · {Object.keys(initial).length}</summary>
      {data.tasks.map((t) => (
        <label key={t.id} className="block my-3">
          {t.title}
          <select
            value={initial[t.id] || ''}
            onChange={(e) => {
              const copy = { ...initial }
              if (e.target.value) copy[t.id] = e.target.value
              else delete copy[t.id]
              change(copy)
            }}
          >
            <option value="">Не отмечена</option>
            <option>В работе</option>
            <option>Готово</option>
          </select>
        </label>
      ))}
    </details>
  )
}
export function applyLinks(d: Journal, id: string, links: Record<string, string>) {
  const row = d.entries.find((e) => e.id === id)!
  row.links = links
  for (const t of d.tasks) if (links[t.id] === 'Готово') t.status = 'Готово'
}

function Select({
  name,
  label,
  values,
  selected,
}: {
  name: string
  label: string
  values: string[]
  selected?: string
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={selected}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  )
}
export function Tasks({ data, start }: { data: Journal; start: (a: Activity) => void }) {
  const [edit, set] = useState<'project' | 'task'>()
  const [p, select] = useState<Project>()
  const [t, pick] = useState<Task>()
  const [error, warn] = useState('')
  function open(value?: Project | Task, kind?: 'task' | 'project') {
    select(value && 'name' in value ? value : undefined)
    pick(value && 'title' in value ? value : undefined)
    set(kind)
    warn('')
  }
  const activity = (
    <label>
      Занятие
      <select name="activity" defaultValue={p?.activity || t?.activity}>
        <option value="">По умолчанию</option>
        {data.catalog.map((a) => (
          <option key={a.title}>{a.title}</option>
        ))}
      </select>
    </label>
  )
  if (edit)
    return (
      <form
        className="panel box stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const fields = Object.fromEntries(fd)
          try {
            if (edit === 'project') {
              const item = project.parse({ ...fields, id: p?.id ?? crypto.randomUUID() })
              if (item.until && item.from > item.until) return warn('Проверьте сроки проекта')
              await update((d) => (d.projects = [...d.projects.filter((x) => x.id !== item.id), item]))
            } else {
              const item = task.parse({
                ...fields,
                id: t?.id ?? crypto.randomUUID(),
                rank: Number(fields.rank),
                minutes: Number(fields.minutes),
                energy: Number(fields.energy),
                focus: Number(fields.focus),
                dependencies: fd.getAll('dependencies'),
              })
              if (circular(data.tasks, item)) return warn('Обнаружена циклическая зависимость')
              if (item.code && data.tasks.some((x) => x.id !== item.id && item.code === x.code))
                return warn('Этот код задачи уже занят')
              await update((d) => (d.tasks = [...d.tasks.filter((x) => x.id !== item.id), item]))
            }
            open()
          } catch {
            warn('Не удалось сохранить. Проверьте поля.')
          }
        }}
      >
        <h2>{edit === 'project' ? 'Проект' : 'Задача'}</h2>
        {edit === 'project' ? (
          <>
            <label>
              Название проекта
              <input required name="name" defaultValue={p?.name} />
            </label>
            <label>
              Цель
              <input name="goal" defaultValue={p?.goal} />
            </label>
            {activity}
            <Select
              name="state"
              label="Статус"
              values={project.shape.state.options}
              selected={p?.state}
            />
            <label>
              Начало
              <input type="date" name="from" defaultValue={p?.from} />
            </label>
            <label>
              Завершение
              <input type="date" name="until" defaultValue={p?.until} />
            </label>
          </>
        ) : (
          <>
            <label>
              Название задачи
              <input required name="title" defaultValue={t?.title} />
            </label>
            <label>
              Проект
              <select name="project" defaultValue={t?.project}>
                <option value="">Без проекта</option>
                {data.projects.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            {activity}
            <label>
              Родительская задача
              <select name="parent" defaultValue={t?.parent}>
                <option value="">Без родителя</option>
                {data.tasks
                  .filter((x) => x.id !== t?.id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.title}
                    </option>
                  ))}
              </select>
            </label>
            <div className="fields">
              <Select
                name="status"
                label="Статус"
                values={task.shape.status.options}
                selected={t?.status}
              />
              <Select
                name="importance"
                label="Важность"
                values={task.shape.importance.options}
                selected={t?.importance || 'P1'}
              />
              <label>
                Порядок
                <input
                  required
                  type="number"
                  min={1}
                  name="rank"
                  defaultValue={t?.rank ?? data.tasks.length + 1}
                />
              </label>
              <label>
                Срок
                <input type="date" name="due" defaultValue={t?.due} />
              </label>
              <label>
                Длительность, мин
                <input required type="number" name="minutes" min={1} defaultValue={t?.minutes ?? 30} />
              </label>
              <Select
                name="horizon"
                label="Горизонт"
                values={['День', 'Неделя', 'Месяц', 'Backlog']}
                selected={t?.horizon}
              />
              <label>
                Энергия, 0–10
                <input
                  type="number"
                  required
                  name="energy"
                  min={0}
                  max={10}
                  defaultValue={t?.energy ?? 5}
                />
              </label>
              <label>
                Концентрация, 0–10
                <input
                  type="number"
                  required
                  name="focus"
                  min={0}
                  max={10}
                  defaultValue={t?.focus ?? 5}
                />
              </label>
            </div>
            <details>
              <summary>Зависимости и поля Notion</summary>
              <div className="stack my-3">
                <fieldset>
                  <legend>Сначала завершить</legend>
                  {data.tasks
                    .filter((x) => x.id !== t?.id)
                    .map((x) => (
                      <label className="choice" key={x.id}>
                        <input
                          type="checkbox"
                          name="dependencies"
                          value={x.id}
                          defaultChecked={t?.dependencies.includes(x.id)}
                        />
                        {x.title}
                      </label>
                    ))}
                </fieldset>
                <label>
                  Код задачи
                  <input name="code" defaultValue={t?.code} />
                </label>
                <label>
                  Направление
                  <input name="area" defaultValue={t?.area} />
                </label>
                <label>
                  Исполнитель
                  <input name="assignee" defaultValue={t?.assignee} />
                </label>
                <Select
                  name="mode"
                  label="Режим"
                  values={['Самостоятельно', 'Совместно', 'Делегировать ИИ']}
                  selected={t?.mode}
                />
                <Select
                  name="kind"
                  label="Тип"
                  values={['Development', 'Learning', 'Maintenance']}
                  selected={t?.kind}
                />
              </div>
            </details>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary">Сохранить</button>
        <button type="button" onClick={() => open()}>
          Отмена
        </button>
      </form>
    )
  return (
    <div className="stack">
      <section className="panel box">
        <div className="heading">
          <h2>Проекты</h2>
          <button className="link" onClick={() => open(undefined, 'project')}>
            + Проект
          </button>
        </div>
        {data.projects.map((x) => (
          <button key={x.id} className="entry" onClick={() => open(x, 'project')}>
            <Folder size={18} />
            {x.name}
            <small className="ml-auto">{x.state}</small>
            <Pencil size={15} />
          </button>
        ))}
      </section>
      <section className="panel box">
        <div className="heading">
          <h2>Список задач</h2>
          <button className="link" onClick={() => open(undefined, 'task')}>
            + Задача
          </button>
        </div>
        {!data.tasks.length && <p>Создайте задачу, чтобы добавить её в рекомендации.</p>}
        {data.tasks
          .slice()
          .sort((a, b) => a.rank - b.rank)
          .map((x) => (
            <div key={x.id} className="entry">
              <input
                type="checkbox"
                aria-label={'Готово ' + x.title}
                checked={x.status === 'Готово'}
                onChange={() =>
                  update((d) => {
                    d.tasks.find((y) => x.id === y.id)!.status =
                      x.status === 'Готово' ? 'В планах' : 'Готово'
                  })
                }
              />
              <button className="text-left grow" onClick={() => open(x, 'task')}>
                <b>{x.title}</b>
                <small>
                  {[
                    data.projects.find((y) => y.id === x.project)?.name,
                    data.tasks.find((y) => y.id === x.parent)?.title,
                    x.status,
                    x.importance,
                    x.minutes + ' мин',
                    x.due,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </button>
              {!blocked(data, x) && (
                <button
                  aria-label={'Начать ' + x.title}
                  className="round"
                  onClick={() => start(activityFor(data, x))}
                >
                  <Play />
                </button>
              )}
            </div>
          ))}
      </section>
    </div>
  )
}
