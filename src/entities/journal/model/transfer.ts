import { configuration } from './branches'
import { validate, type Journal } from './schema'
import { latest } from './survey'
import type { Task } from './tasks'

export type ExportKind = 'full' | 'configuration' | 'public'
export type ShareOptions = { pages?: boolean; files?: boolean }
export function privateTasks(d: Journal) {
  const projects = new Map(d.projects.map((p) => [p.id, p]))
  const tasks = new Map(d.tasks.map((t) => [t.id, t]))
  const result = new Set<string>()
  for (const task of d.tasks) {
    const visited = new Set<string>()
    let node: Task | undefined = task
    while (node) {
      if (
        node.private ||
        visited.has(node.id) ||
        (node.project && (!projects.has(node.project) || projects.get(node.project)?.private)) ||
        (node.parent && !tasks.has(node.parent))
      ) {
        result.add(task.id)
        break
      }
      visited.add(node.id)
      node = tasks.get(node.parent)
    }
  }
  return result
}
export function forExport(d: Journal, kind: ExportKind, options: ShareOptions = {}) {
  if (kind === 'full') return d
  const c = configuration(d)
  if (kind === 'configuration') return c
  const excluded = privateTasks(c)
  c.projects = c.projects.filter((p) => !p.private)
  c.tasks = c.tasks.filter((t) => !excluded.has(t.id))
  const allowed = new Set(c.tasks.map((t) => t.id))
  c.plans = c.plans.filter((p) => !p.task || allowed.has(p.task))
  for (const task of c.tasks) task.dependencies = task.dependencies.filter((id) => allowed.has(id))
  for (const row of [...c.tasks, ...c.catalog]) {
    if (row.pomodoro) {
      row.pomodoro.steps = row.pomodoro.steps.filter((s) => !s.subtaskId || allowed.has(s.subtaskId))
      if (!row.pomodoro.steps.length) delete row.pomodoro
    }
  }
  c.catalog = c.catalog.filter((a) => !a.taskId || allowed.has(a.taskId))
  c.projectPages = options.pages
    ? c.projectPages.filter((page) => c.projects.some((p) => p.id === page.projectId))
    : []
  if (!options.files)
    for (const page of c.projectPages) page.blocks = page.blocks.filter((b) => b.kind !== 'file')
  c.templates = latest(c.templates)
  for (const t of c.templates) {
    delete t.parent
    t.comment = ''
  }
  return validate(c)
}

export function importOptions(d: Journal) {
  return [
    ...Object.entries(d.customGroups).map(([id, g]) => ({
      id: 'group:' + id,
      label: 'Группа · ' + g.name,
    })),
    ...d.catalog.map((a) => ({ id: 'activity:' + a.title, label: 'Занятие · ' + a.title })),
    ...d.projects.map((p) => ({ id: 'project:' + p.id, label: 'Проект · ' + p.name })),
    ...d.tasks.map((t) => ({ id: 'task:' + t.id, label: 'Задача · ' + t.title })),
    ...latest(d.templates, true).map((t) => ({ id: 'template:' + t.id, label: 'Набор · ' + t.name })),
    ...d.plans.map((p) => ({ id: 'plan:' + p.id, label: 'План · ' + p.name })),
    ...d.goals.map((g) => ({
      id: 'goal:' + g.id,
      label: 'Цель · ' + (d.customGroups[g.target]?.name ?? g.target),
    })),
  ]
}
function selectConfig(raw: Journal, selected?: Set<string>) {
  const c = configuration(raw)
  if (!selected) return c
  const ids = new Set(selected)
  // A whole project includes its tasks. A selected task only needs its ancestors and prerequisites.
  for (const t of c.tasks) if (selected.has('project:' + t.project)) ids.add('task:' + t.id)
  c.plans = c.plans.filter((p) => ids.has('plan:' + p.id))
  for (const p of c.plans)
    if (p.task) ids.add('task:' + p.task)
    else if (!p.habit) ids.add('activity:' + p.name)
  c.goals = c.goals.filter((g) => ids.has('goal:' + g.id))
  for (const g of c.goals) ids.add((c.customGroups[g.target] ? 'group:' : 'activity:') + g.target)
  const byId = new Map(c.tasks.map((t) => ['task:' + t.id, t]))
  for (const id of ids) {
    const t = byId.get(id)
    if (!t) continue
    if (t.project) ids.add('project:' + t.project)
    if (t.activity) ids.add('activity:' + t.activity)
    for (const key of [
      t.parent,
      ...t.dependencies,
      ...(t.pomodoro?.steps.map((s) => s.subtaskId) ?? []),
    ])
      if (key) ids.add('task:' + key)
  }
  c.tasks = c.tasks.filter((t) => ids.has('task:' + t.id))
  c.projects = c.projects.filter((p) => ids.has('project:' + p.id))
  c.projectPages = c.projectPages.filter((p) => ids.has('project:' + p.projectId))
  for (const p of c.projects) if (p.activity) ids.add('activity:' + p.activity)
  c.catalog = c.catalog.filter((a) => ids.has('activity:' + a.title))
  for (const a of c.catalog) {
    for (const g of [a.group, ...(a.extraGroups ?? []).map((g) => g.id)]) ids.add('group:' + g)
    if (a.template) ids.add('template:' + a.template)
  }
  c.templates = c.templates.filter((t) => ids.has('template:' + t.id))
  c.customGroups = Object.fromEntries(
    Object.entries(c.customGroups).filter(([id]) => ids.has('group:' + id)),
  )
  return c
}

function allocator(names: string[]) {
  const taken = new Set(names.map((s) => s.toLowerCase()))
  return (name: string) => {
    let result = name
    for (let n = 2; taken.has(result.toLowerCase()); n++) result = name + ' (' + n + ')'
    taken.add(result.toLowerCase())
    return result
  }
}
// Incoming objects form an independent copy. Re-key the entire graph, even if a local ID matches.
export function mergeConfig(current: Journal, source: Journal, selected?: Set<string>) {
  const d = structuredClone(current),
    c = selectConfig(source, selected)
  const fileIds = new Map<string, string>()
  const ids = new Map<string, string>()
  const id = (key: string) => {
    if (!key) return ''
    if (!ids.has(key)) ids.set(key, crypto.randomUUID())
    return ids.get(key)!
  }
  const groupName = allocator(Object.values(d.customGroups).map((g) => g.name))
  for (const [key, g] of Object.entries(c.customGroups))
    d.customGroups[id(key)] = { ...g, name: groupName(g.name) }
  const activityName = allocator(d.catalog.map((a) => a.title))
  const names = new Map(c.catalog.map((a) => [a.title, activityName(a.title)]))
  for (const a of c.catalog) {
    a.id = crypto.randomUUID()
    a.title = names.get(a.title)!
    a.group = id(a.group)
    a.groupName = d.customGroups[a.group]?.name
    for (const g of a.extraGroups ?? []) {
      g.id = id(g.id)
      g.name = d.customGroups[g.id]?.name ?? g.name
    }
    if (a.template) a.template = id(a.template)
    if (a.taskId) a.taskId = id(a.taskId)
    for (const step of a.pomodoro?.steps ?? []) if (step.subtaskId) step.subtaskId = id(step.subtaskId)
  }
  const projectName = allocator(d.projects.map((p) => p.name))
  for (const p of c.projects) {
    p.id = id(p.id)
    p.name = projectName(p.name)
    p.activity = names.get(p.activity) ?? ''
  }
  const taskName = allocator(d.tasks.map((t) => t.title))
  const codes = allocator(d.tasks.map((t) => t.code))
  for (const t of c.tasks) {
    t.id = id(t.id)
    t.title = taskName(t.title)
    t.parent = id(t.parent)
    t.project = id(t.project)
    t.activity = names.get(t.activity) ?? ''
    t.dependencies = t.dependencies.map(id)
    if (t.code) t.code = codes(t.code)
  }
  for (const t of c.tasks)
    for (const s of t.pomodoro?.steps ?? [])
      if (s.subtaskId) {
        s.subtaskId = id(s.subtaskId)
        s.title = c.tasks.find((x) => x.id === s.subtaskId)?.title ?? s.title
      }
  for (const p of c.projectPages) {
    p.id = id(p.id)
    p.projectId = id(p.projectId)
    for (const b of p.blocks) {
      if (b.kind === 'file') fileIds.set(b.id, id(b.id))
      b.id = id(b.id)
      if (b.kind === 'page') b.pageId = id(b.pageId)
    }
  }
  for (const p of c.plans) {
    p.id = id(p.id)
    p.task = id(p.task)
    if (p.task) p.name = c.tasks.find((t) => t.id === p.task)?.title ?? p.name
    else if (!p.habit) p.name = names.get(p.name) ?? p.name
  }
  for (const g of c.goals) {
    g.id = id(g.id)
    g.target = names.get(g.target) ?? id(g.target)
  }
  for (const t of c.templates) {
    t.id = id(t.id)
    t.version = id(t.version)
    if (t.parent) t.parent = id(t.parent)
    delete t.presetId
  }
  d.catalog.push(...c.catalog)
  d.tasks.push(...c.tasks)
  d.projects.push(...c.projects)
  d.projectPages.push(...c.projectPages)
  d.plans.push(...c.plans)
  d.goals.push(...c.goals)
  d.templates.push(...c.templates)
  return { data: validate(d), fileIds }
}
