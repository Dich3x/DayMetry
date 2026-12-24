import { z } from 'zod'
import { task, project, circular } from './tasks'
import type { Journal } from './db'
import { endpoint } from './sync'

const collection = z.object({ projects: z.array(project), tasks: z.array(task) })
const preview = z.object({
  token: z.string().min(1),
  changes: z.array(
    z.object({
      id: z.string(),
      local: z.string(),
      remote: z.string(),
      action: z.enum(['import', 'export', 'conflict']),
    }),
  ),
})
export type Preview = z.infer<typeof preview>
export function planning(d: Journal) {
  return collection.parse({ projects: d.projects, tasks: d.tasks })
}
export function checkRelations(input: unknown) {
  const data = collection.parse(input)
  const projects = new Set(data.projects.map((p) => p.id))
  const tasks = new Set(data.tasks.map((t) => t.id))
  if (projects.size !== data.projects.length || tasks.size !== data.tasks.length)
    throw Error('Повторяющийся ID')
  for (const t of data.tasks) {
    if (
      (t.project && !projects.has(t.project)) ||
      (t.parent && !tasks.has(t.parent)) ||
      t.dependencies.some((id) => !tasks.has(id)) ||
      circular(data.tasks, t)
    )
      throw Error('Проверьте связи')
  }
  return data
}
async function request(server: string, method: string, body: unknown) {
  const response = await fetch(endpoint(server) + '/v1/notion/' + method, {
    method: 'POST',
    credentials: 'include',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return response.json()
}
export async function planSync(url: string, d: Journal) {
  return preview.parse(await request(url, 'preview', planning(d)))
}
export async function applySync(url: string, token: string, decisions: Record<string, string>) {
  return checkRelations(await request(url, 'apply', { token, decisions }))
}
