import { z } from 'zod'
import { branches, configuration, journalPart, logSchema, type Branch } from './branches'
import { validate, type Journal } from './schema'
import { attachments } from './documents'

const key = z.union([
  z.int().nonnegative(),
  z.string().refine((k) => !['__proto__', 'prototype', 'constructor'].includes(k)),
])
const patch = z.object({
  path: z.array(key).min(1).max(64),
  op: z.enum(['add', 'change', 'remove']),
  value: z.unknown().optional(),
})
export type Patch = z.infer<typeof patch>
export const revision = z.object({
  seq: z.int().positive().optional(),
  branch: z.enum(branches),
  batch: z.string(),
  at: z.number().nonnegative(),
  title: z.string().min(1),
  description: z.string(),
  changes: z.array(patch),
  snapshot: z.record(z.string(), z.unknown()).optional(),
})
export type Revision = z.infer<typeof revision>
export type State = Record<string, unknown>
export function projectState(d: Journal, branch: Branch, files: Record<string, string> = {}): State {
  const part = branch === 'journal' ? journalPart(d) : { ...configuration(d), files }
  return JSON.parse(JSON.stringify(part))
}

export function checkedState(state: State, branch: Branch) {
  if (branch === 'journal') return logSchema.parse(state)
  const data = validate(state)
  const ids = new Set(attachments(data.projectPages).map((f) => f.id))
  const files = z.record(z.string(), z.string().regex(/^[a-f0-9]{64}$/)).parse(state.files)
  if (Object.keys(files).some((id) => !ids.has(id))) throw Error('Лишнее вложение в версии')
  return { ...configuration(data), files }
}
const object = (value: unknown): value is State =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
// Trim a shared suffix as well as a prefix, so prepending a row costs one insertion.
export function differences(before: State, after: State) {
  const patches: Patch[] = []
  function diff(a: unknown, b: unknown, path: Patch['path']) {
    if (a === b) return
    if (Array.isArray(a) && Array.isArray(b)) {
      let from = 0,
        m = a.length,
        n = b.length
      while (from < m && from < n && same(a[from], b[from])) from++
      while (m > from && n > from && same(a[m - 1], b[n - 1])) {
        m--
        n--
      }
      const end = Math.min(m, n)
      for (let i = from; i < end; i++) diff(a[i], b[i], [...path, i])
      for (let i = m - 1; i >= end; i--) patches.push({ path: [...path, i], op: 'remove' })
      for (let i = end; i < n; i++) patches.push({ path: [...path, i], op: 'add', value: b[i] })
    } else if (object(a) && object(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const p = [...path, k]
        if (!Object.hasOwn(b, k)) patches.push({ path: p, op: 'remove' })
        else if (!Object.hasOwn(a, k)) patches.push({ path: p, op: 'add', value: b[k] })
        else diff(a[k], b[k], p)
      }
    } else patches.push({ path, op: 'change', value: b })
  }
  diff(before, after, [])
  return patches
}

function invalid(): never {
  throw Error('Повреждена цепочка изменений')
}
export function applyPatches(state: State, changes: Patch[]) {
  for (const { path, op, value } of changes) {
    let node: unknown = state
    for (const [i, k] of path.entries()) {
      if (
        Array.isArray(node)
          ? typeof k !== 'number' || k < 0 || k > node.length
          : !object(node) ||
            typeof k !== 'string' ||
            ['__proto__', 'constructor', 'prototype'].includes(k)
      )
        invalid()
      const row = node as State
      if (i < path.length - 1) {
        if (!Object.hasOwn(row, k)) invalid()
        node = row[k]
        continue
      }
      if (op !== 'remove' && value === undefined) invalid()
      if (op !== 'add' && !Object.hasOwn(row, k)) invalid()
      if (Array.isArray(node) && typeof k === 'number' && op !== 'change') {
        if (op === 'remove') node.splice(k, 1)
        else node.splice(k, 0, structuredClone(value))
      } else if (op === 'remove') delete row[k]
      else {
        if (op === 'add' && Object.hasOwn(row, k)) invalid()
        row[k] = structuredClone(value)
      }
    }
  }
  return state
}
export function replay(rows: Revision[], branch: Branch, until = Infinity) {
  const chain = rows.filter((r) => r.branch === branch && (r.seq ?? 0) <= until)
  const start = chain.findLastIndex((r) => !!r.snapshot)
  if (start < 0) return undefined
  const state = structuredClone(chain[start].snapshot!)
  for (const row of chain.slice(start + 1)) applyPatches(state, row.changes)
  return state
}
export function point(rows: Revision[], row: Revision) {
  return Math.max(...rows.filter((r) => r.batch === row.batch).map((r) => r.seq!))
}
export function describe(changes: Patch[]) {
  const counts = { add: 0, change: 0, remove: 0 }
  for (const p of changes) counts[p.op]++
  return 'Добавлено ' + counts.add + ' · изменено ' + counts.change + ' · удалено ' + counts.remove
}
