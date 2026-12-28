import type { Journal } from './schema'
import type { Task } from './tasks'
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
