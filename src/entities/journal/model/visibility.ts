import type { Journal, Activity } from './schema'
import { templateIds } from './survey'
import { today } from './day'
import { nextDay } from './recurrence'

export type Identity = { kind: 'group' | 'activity' | 'task' | 'project'; id: string }
export const kindNames = { group: 'Группа', activity: 'Занятие', task: 'Задача', project: 'Проект' }
type Entity = Identity & {
  name: string
  row: { hidden?: boolean }
  reason?: string
  linked: Set<Entity>
}
const key = (x: Identity) => x.kind + ':' + x.id
const groups = (a: Activity) => [a.group, ...(a.extraGroups ?? []).map((g) => g.id)].filter(Boolean)
export function visibility(d: Journal) {
  const items = new Map<string, Entity>()
  function add(item: Identity, name: string, row: Entity['row']) {
    items.set(key(item), {
      ...item,
      name,
      row,
      reason: row.hidden ? 'Скрыто вручную' : undefined,
      linked: new Set(),
    })
  }
  for (const [id, g] of Object.entries(d.customGroups)) add({ kind: 'group', id }, g.name, g)
  const activities = new Map(d.catalog.map((a) => [a.title, a.id!]))
  for (const a of d.catalog) add({ kind: 'activity', id: a.id! }, a.title, a)
  for (const p of d.projects) add({ kind: 'project', id: p.id }, p.name, p)
  for (const t of d.tasks) add({ kind: 'task', id: t.id }, t.title, t)
  const get = (kind: Identity['kind'], id?: string) => (id ? items.get(kind + ':' + id) : undefined)
  function link(item: Entity, other: Entity | undefined, inherit = false) {
    if (!other) return
    item.linked.add(other)
    other.linked.add(item)
    if (inherit && other.reason && !item.reason)
      item.reason = kindNames[other.kind] + ' «' + other.name + '» скрывается'
  }
  for (const a of d.catalog) {
    const item = get('activity', a.id)!
    const keys = groups(a)
    const all = keys.every((id) => get('group', id)?.reason)
    for (const id of keys) link(item, get('group', id), all)
  }
  for (const p of d.projects)
    link(get('project', p.id)!, get('activity', p.activityId ?? activities.get(p.activity)), true)
  const children = new Map<string, Entity[]>()
  for (const t of d.tasks) {
    const item = get('task', t.id)!
    link(item, get('activity', t.activityId ?? activities.get(t.activity)), true)
    link(item, get('project', t.project), true)
    link(item, get('task', t.parent))
    for (const id of t.dependencies) link(item, get('task', id))
    if (t.parent) {
      const list = children.get(t.parent) ?? []
      list.push(item)
      children.set(t.parent, list)
    }
  }
  const queue = [...items.values()].filter((x) => x.kind === 'task' && x.reason)
  for (const parent of queue)
    for (const child of children.get(parent.id) ?? [])
      if (!child.reason) {
        link(child, parent, true)
        queue.push(child)
      }
  function hidden(a: Activity) {
    const ids = groups(a)
    return !!(
      get('task', a.taskId)?.reason ||
      get('activity', a.id ?? activities.get(a.title))?.reason ||
      (ids.length && ids.every((id) => get('group', id)?.reason))
    )
  }
  function entryHidden(e: Journal['entries'][number]) {
    return (
      hidden(e.activity) ||
      Object.keys(e.links ?? {}).some((id) => get('task', id)?.reason) ||
      e.associations?.some((x) => get('project', x.project)?.reason)
    )
  }
  const plans = d.plans.filter((p) =>
    p.task
      ? !get('task', p.task)?.reason
      : p.habit || !get('activity', p.activityId ?? activities.get(p.name))?.reason,
  )
  const goals = d.goals.filter(
    (g) =>
      !get('group', g.target)?.reason &&
      !get('activity', g.activityId ?? activities.get(g.target))?.reason,
  )
  return { items, get, hidden, entryHidden, plans, goals }
}
const sources = new WeakMap<Journal, Journal>()
export function completeData(d: Journal) {
  return sources.get(d) ?? d
}
export function tasksForCompletion(d: Journal) {
  const all = completeData(d)
  if (d === all) return d.tasks
  const visible = new Set(d.tasks.map((t) => t.id))
  return all.tasks.map((t) => (visible.has(t.id) ? t : { ...t, hidden: true }))
}
export function visibleJournal(d: Journal): Journal {
  const v = visibility(d)
  if (![...v.items.values()].some((x) => x.reason)) return d
  const entries = d.entries
    .filter((e) => !v.entryHidden(e))
    .map((e) => {
      const a = e.activity
      const groupIds = groups(a)
      if (!groupIds.some((id) => v.get('group', id)?.reason)) return e
      const [group, ...rest] = groupIds.filter((id) => !v.get('group', id)?.reason)
      return {
        ...e,
        activity: {
          ...a,
          group: group ?? '',
          groupName: d.customGroups[group]?.name,
          groupColor: d.customGroups[group]?.color,
          extraGroups: rest.map((id) => ({ id, name: d.customGroups[id]?.name ?? id })),
        },
      }
    })
  const ids = new Set(entries.map((e) => e.id))
  const view = {
    ...d,
    customGroups: Object.fromEntries(
      Object.entries(d.customGroups).filter(([id]) => !v.get('group', id)?.reason),
    ),
    catalog: d.catalog.filter((a) => !v.get('activity', a.id)?.reason),
    projects: d.projects.filter((p) => !v.get('project', p.id)?.reason),
    projectPages: d.projectPages.filter((p) => !v.get('project', p.projectId)?.reason),
    tasks: d.tasks.filter((t) => !v.get('task', t.id)?.reason),
    entries,
    observations: d.observations.filter(
      (o) => !v.get('task', o.taskId)?.reason && (!o.session || ids.has(o.session)),
    ),
    goals: v.goals,
    plans: v.plans,
  }
  sources.set(view, d)
  return view
}
export function setHidden(d: Journal, target: Identity, hide: boolean) {
  const before = visibility(d)
  const item = before.items.get(key(target))
  if (!item) throw Error('Объект уже удалён.')
  const prior = item.row.hidden
  item.row.hidden = hide
  const after = visibility(d)
  const changed = [...after.items]
    .filter(([k, x]) => !!x.reason !== !!before.items.get(k)?.reason)
    .map(([, x]) => x)
  if (hide) {
    const timers = d.timer ? [...d.pausedTimers, d.timer] : d.pausedTimers
    if (timers.some((t) => after.hidden(t.activity) && !before.hidden(t.activity))) {
      if (prior === undefined) delete item.row.hidden
      else item.row.hidden = prior
      throw Error('Сначала завершите связанный таймер, в том числе поставленный на паузу.')
    }
  } else {
    const next = nextDay(today(new Date(), d.timeZone))
    for (const x of changed)
      if (x.kind === 'task') {
        const r = d.tasks.find((t) => t.id === x.id)?.repeat
        if (r?.mode === 'auto' && r.from < next) {
          r.start ??= r.from
          r.from = next
        }
      }
  }
  return {
    items: changed.map((x) => kindNames[x.kind] + ' · ' + x.name),
    plans: before.plans.length - after.plans.length,
    goals: before.goals.length - after.goals.length,
    entries: d.entries.filter((e) => after.entryHidden(e) && !before.entryHidden(e)).length,
  }
}

export function connections(d: Journal, ref: Identity) {
  const v = visibility(d)
  const item = v.items.get(key(ref))
  if (!item) return
  const related = [item, ...item.linked]
  const scope = new Set([key(ref)])
  for (const id of scope) {
    const node = v.items.get(id)!
    for (const n of node.linked) {
      if (
        (node.kind === 'group' && n.kind === 'activity') ||
        (node.kind === 'activity' && (n.kind === 'project' || n.kind === 'task')) ||
        (node.kind === 'project' && n.kind === 'task') ||
        (node.kind === 'task' &&
          n.kind === 'task' &&
          d.tasks.find((t) => t.id === n.id)?.parent === node.id)
      )
        scope.add(key(n))
    }
  }
  const has = (kind: Identity['kind'], id?: string) => !!id && scope.has(key({ kind, id }))
  const activities = d.catalog.filter((a) =>
    related.some((x) => x.kind === 'activity' && x.id === a.id),
  )
  const names = new Set(activities.map((a) => a.title))
  const templates = new Set(activities.flatMap(templateIds))
  const records = d.entries.filter(
    (e) =>
      has('task', e.activity.taskId) ||
      Object.keys(e.links ?? {}).some((id) => has('task', id)) ||
      e.associations?.some((x) => has('project', x.project)) ||
      (ref.kind === 'activity' &&
        (e.activity.id ? e.activity.id === ref.id : names.has(e.activity.title))) ||
      groups(e.activity).some((id) => ref.kind === 'group' && ref.id === id),
  )
  return {
    item,
    linked: [...item.linked],
    plans: d.plans.filter((p) => has('task', p.task) || (!p.habit && names.has(p.name))),
    goals: d.goals.filter((g) => has('group', g.target) || names.has(g.target)),
    templates: d.templates.filter((t) => templates.has(t.id)),
    pages: d.projectPages.filter((p) => has('project', p.projectId)),
    records,
  }
}
