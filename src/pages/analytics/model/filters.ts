import { matchesGroups, type Journal, type Entry } from '@/entities/journal'
export const emptyFilters: Record<
  'groups' | 'activities' | 'projects' | 'tasks' | 'methods' | 'versions',
  string[]
> = {
  groups: [],
  activities: [],
  projects: [],
  tasks: [],
  methods: [],
  versions: [],
}
export type Filters = typeof emptyFilters
export function filterEntries(data: Journal, f: Filters): Entry[] {
  const tasks = new Set(
    data.tasks
      .filter(
        (t) =>
          (!f.projects.length || f.projects.includes(t.project)) &&
          (!f.tasks.length || f.tasks.includes(t.id)),
      )
      .map((t) => t.id),
  )
  return data.entries.filter((e) => {
    if (!matchesGroups(e.activity, f.groups)) return false
    if (f.activities.length && !f.activities.includes(e.activity.title)) return false
    if (!f.projects.length && !f.tasks.length) return true
    return (
      e.associations?.some(
        (x) =>
          (!f.projects.length || f.projects.includes(x.project)) &&
          (!f.tasks.length || f.tasks.includes(x.id)),
      ) ||
      tasks.has(e.activity.taskId ?? '') ||
      Object.keys(e.links ?? {}).some((id) => tasks.has(id))
    )
  })
}
