import { scheduleEntries, memberships, type Journal } from '@/entities/journal'
import { MultiSelect, type Option } from '@/shared/ui/MultiSelect'
import { activityKey, emptyFilters, type Filters } from '../model/filters'
export function FiltersPanel({
  data,
  value,
  change,
}: {
  data: Journal
  value: Filters
  change: (f: Filters) => void
}) {
  const options: (keyof Filters)[] = [
    'groups',
    'activities',
    'projects',
    'tasks',
    'methods',
    'versions',
  ]
  const entries = scheduleEntries(data)
  const past = entries.flatMap((e) => e.associations ?? [])
  const projects = new Map([
    ...past.filter((x) => x.project).map((x) => [x.project, x.projectName + ' · архив'] as const),
    ...data.projects.map((p) => [p.id, p.name] as const),
  ])
  const tasks = Array.from(
    new Map(
      [...past.map((x) => ({ ...x, title: x.title + ' · архив' })), ...data.tasks]
        .filter((t) => !value.projects.length || value.projects.includes(t.project))
        .map((x) => [x.id, x]),
    ).values(),
  )
  const fields: Record<keyof Filters, [string, Option[]]> = {
    groups: [
      'Группы',
      Array.from(
        new Map(entries.flatMap((e) => memberships(e.activity).map((g) => [g.id, g.name]))),
        ([id, label]) => ({ id, label }),
      ),
    ],
    activities: [
      'Занятия',
      Array.from(
        new Map(
          entries.map((e) => [
            activityKey(e),
            data.catalog.find((a) => a.id === e.activity.id)?.title ?? e.activity.title,
          ]),
        ),
        ([id, label]) => ({ id, label }),
      ),
    ],
    projects: ['Проекты', Array.from(projects, ([id, label]) => ({ id, label }))],
    tasks: ['Задачи', tasks.map((t) => ({ id: t.id, label: t.title }))],
    methods: [
      'Способы оценки',
      Array.from(new Set(data.observations.map((o) => o.method)), (id) => ({ id, label: id })),
    ],
    versions: [
      'Версии',
      data.templates.map((t) => ({
        id: t.version,
        label:
          t.name +
          ' · ' +
          t.comment +
          (t.date ? ' · ' + new Date(t.date).toLocaleString('ru') : ''),
      })),
    ],
  }
  return (
    <>
      <div className="fields mt-3 items-start">
        {options.map((key) => (
          <MultiSelect
            key={key}
            label={fields[key][0]}
            options={fields[key][1]}
            values={value[key]}
            change={(ids) => {
              const next = { ...value, [key]: ids }
              if (key === 'projects' && ids.length)
                next.tasks = value.tasks.filter((id) =>
                  data.tasks.some((t) => t.id === id && ids.includes(t.project)),
                )
              change(next)
            }}
          />
        ))}
      </div>
      <div>
        <button className="link" onClick={() => change(emptyFilters)}>
          Сбросить все фильтры
        </button>
      </div>
    </>
  )
}
