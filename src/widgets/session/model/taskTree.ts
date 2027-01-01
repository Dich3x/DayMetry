import { memberships, type Activity, type Journal, type TimerTask } from '@/entities/journal'
import type { Appearance } from '@/shared/lib/appearance'

export type TimerCard = {
  key: string
  label: 'Группа' | 'Занятие' | 'Проект' | 'Задача' | 'Подзадача'
  title: string
  mark: Appearance
  children: Map<string, TimerCard>
  count: number
  item?: Activity
  reason?: string
}

// Insert paths in recommendation order. The best available descendant determines
// a branch's position, and empty branches never enter the picker.
export function taskTree(data: Journal, ranked?: (TimerTask & { reason: string })[]) {
  const root = new Map<string, TimerCard>()
  const rows =
    ranked ??
    data.catalog
      .filter((a) => a.id !== data.activityTimer?.activity.id && !a.taskId)
      .map((item) => ({ item, pathActivity: item }))
  for (const row of rows) {
    const { pathActivity: activity, item } = row
    const groups = activity
      ? memberships(activity).filter((g) => g.id && data.customGroups[g.id])
      : []
    for (const group of groups.length ? groups : [undefined]) {
      let level = root
      function add(key: string, label: TimerCard['label'], title: string, mark: Appearance) {
        let card = level.get(key)
        if (!card) {
          card = { key, title, label, mark, count: 0, children: new Map() }
          level.set(key, card)
        }
        card.count++
        level = card.children
        return card
      }
      if (group) {
        const g = data.customGroups[group.id]
        add('group:' + group.id, 'Группа', g.name, { icon: g.icon ?? 'Folder', color: g.color })
      }
      if (activity) {
        const card = add(
          'activity:' + (activity.id ?? activity.title),
          'Занятие',
          activity.title,
          activity,
        )
        if (!('task' in row)) card.item = item
      }
      if (!('task' in row)) continue
      const { task, parents, pathProject: project, reason } = row
      if (project)
        add('project:' + project.id, 'Проект', project.name, {
          icon: project.icon ?? 'Briefcase',
          color: project.color,
        })
      for (const [i, parent] of parents.entries())
        add('task:' + parent.id, i ? 'Подзадача' : 'Задача', parent.title, {
          icon: parent.icon ?? 'Folder',
          color: parent.color,
        })
      const leaf = add('task:' + task.id, parents.length ? 'Подзадача' : 'Задача', task.title, item)
      leaf.item = item
      leaf.reason = reason
    }
  }
  return root
}

// Resolve by stable keys so sorting and live changes never substitute a different parent.
export function timerLevel(root: Map<string, TimerCard>, path: string[]) {
  const trail: TimerCard[] = []
  let level = root
  for (const key of path.slice(0, -1)) {
    const parent = level.get(key)
    if (!parent?.children.size) break
    trail.push(parent)
    level = parent.children
  }
  const cards = [...level.values()]
  const index = Math.max(
    0,
    cards.findIndex((c) => c.key === path[trail.length]),
  )
  return { trail, cards, index }
}
