import { z } from 'zod'
import { attachments } from '../model/documents'
import { validate, type Journal } from '../model/schema'
import { db } from './database'
import { digest, ensureSame, read, stores, record, writeCurrent } from './versions'
import { forExport, mergeConfig, type ExportKind, type ShareOptions } from '../model/transfer'
import { joinBranches, journalPart, resumeSnapshot, type Branch } from '../model/branches'
import { applyPatches, checkedState, revision, type Revision, type State } from '../model/revisions'
declare const __MANIFEST__: {
  application: string
  applicationVersion: string
  dependencies: Record<string, string>
}

function encode(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.readAsDataURL(blob)
  })
}
const archive = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  data: z.unknown().transform(validate),
  files: z
    .array(z.object({ id: z.string(), content: z.union([z.literal(''), z.base64()]) }))
    .default([]),
  unavailable: z.array(z.string()).default([]),
})
export function importJournal(json: string) {
  const { data, files, unavailable } = archive.parse(JSON.parse(json))
  const sizes = new Map(attachments(data.projectPages).map((f) => [f.id, f.size]))
  const decoded = files.map((f) => {
    const bytes = Uint8Array.from(atob(f.content), (char) => char.charCodeAt(0))
    if (sizes.get(f.id) !== bytes.length) throw Error('Вложение повреждено')
    sizes.delete(f.id)
    return { id: f.id, blob: new Blob([bytes], { type: 'application/octet-stream' }) }
  })
  for (const id of unavailable) {
    if (!sizes.delete(id)) throw Error('Неизвестный идентификатор вложения')
  }
  if (sizes.size) throw Error('Копия не содержит всех вложений')
  return { data, files: decoded, unavailable }
}
const modern = z.object({
  version: z.literal(3),
  formatVersion: z.literal(3),
  unpackerVersion: z.literal('1.0.0'),
  application: z.literal('DayMetry'),
  applicationVersion: z.string(),
  dependencies: z.record(z.string(), z.string()),
  exportedAt: z.iso.datetime(),
  exportType: z.enum(['full', 'configuration', 'public']),
  data: z.unknown(),
  files: archive.shape.files,
  unavailable: archive.shape.unavailable,
  history: z.array(revision),
  objects: z.array(z.object({ id: z.string(), content: z.string() })),
})
export async function exportJournal(
  input: Journal,
  kind: ExportKind = 'full',
  options: ShareOptions = {},
  standalone = false,
) {
  const data = forExport(input, kind, options)
  const { history, stored, objects } = await db.transaction('r', stores, async () => {
    if (!standalone) ensureSame(await read(), input)
    const history =
      standalone || kind === 'public'
        ? []
        : kind === 'full'
          ? await db.revisions.toArray()
          : await db.revisions.where('branch').equals('configuration').toArray()
    const stored = await db.files.bulkGet(attachments(data.projectPages).map((f) => f.id))
    const objects = history.length ? await db.objects.toArray() : []
    return { history, stored, objects }
  })
  const files = [],
    unavailable: string[] = [],
    seen = new Set<string>()
  for (const [i, file] of attachments(data.projectPages).entries()) {
    const value = stored[i]
    if (!value) {
      unavailable.push(file.id)
      continue
    }
    if (file.size !== value.blob.size) throw Error('Размер файла отличается от сохранённого')
    files.push({ id: file.id, content: await encode(value.blob) })
    seen.add(value.hash ?? (await digest(value.blob)))
  }
  const archived = []
  for (const file of objects)
    if (!seen.has(file.id)) archived.push({ id: file.id, content: await encode(file.blob) })
  const payload = {
    ...__MANIFEST__,
    version: 3,
    formatVersion: 3,
    unpackerVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    exportType: kind,
    data,
    files,
    unavailable,
    history,
    objects: archived,
  }
  return JSON.stringify({ ...payload, checksum: await digest(JSON.stringify(payload)) })
}

export type Copy = Awaited<ReturnType<typeof readArchive>>
export async function readArchive(text: string) {
  const raw = JSON.parse(text)
  // Versions 1 and 2 have only the working tree. Migrate through the legacy reader.
  if (raw?.version === 1 || raw?.version === 2)
    return {
      ...importJournal(text),
      kind: 'full' as const,
      at: 0,
      history: [] as Revision[],
      objects: new Map<string, Blob>(),
    }
  const { checksum, ...payload } = raw
  if (checksum !== (await digest(JSON.stringify(payload)))) throw Error('Нарушена целостность архива.')
  const m = modern.parse(payload)
  const copy = importJournal(JSON.stringify({ ...m, version: 2 }))
  const objects = new Map<string, Blob>()
  for (const file of copy.files) objects.set(await digest(file.blob), file.blob)
  for (const file of m.objects) {
    const blob = new Blob([Uint8Array.from(atob(file.content), (v) => v.charCodeAt(0))])
    if ((await digest(blob)) !== file.id) throw Error('Повреждено вложение из истории.')
    objects.set(file.id, blob)
  }
  const states = new Map<Branch, State>()
  let last = 0
  const needed = new Set<string>()
  const keys = new Set<string>()
  for (const r of m.history) {
    if (
      keys.has(r.branch + r.batch) ||
      !r.seq ||
      r.seq <= last ||
      m.exportType === 'public' ||
      (m.exportType === 'configuration' && r.branch === 'journal')
    )
      throw Error('Неверная последовательность версий.')
    keys.add(r.branch + r.batch)
    last = r.seq
    const old = states.get(r.branch)
    const state = r.snapshot ? structuredClone(r.snapshot) : old && applyPatches(old, r.changes)
    if (!state) throw Error('Нет исходного снимка.')
    const data = checkedState(state, r.branch)
    if ('files' in data) {
      for (const f of attachments(data.projectPages)) {
        const hash = data.files[f.id]
        if (!hash) continue
        if (objects.get(hash)?.size !== f.size) throw Error('Нет файла для восстановления.')
        needed.add(hash)
      }
    }
    states.set(r.branch, state)
  }
  for (const hash of objects.keys()) if (!needed.has(hash)) objects.delete(hash)
  return { ...copy, kind: m.exportType, at: Date.parse(m.exportedAt), history: m.history, objects }
}
export type ImportMode = 'replace' | 'merge' | 'select'
export function importPreview(current: Journal, copy: Copy, mode: ImportMode, selected?: Set<string>) {
  if (mode === 'replace') {
    const full = copy.kind === 'full'
    const d = full ? structuredClone(copy.data) : joinBranches(copy.data, journalPart(current))
    return { data: resumeSnapshot(d, copy.at, full), files: copy.files }
  }
  const { data, fileIds } = mergeConfig(current, copy.data, mode === 'select' ? selected : undefined)
  const files = copy.files.flatMap((f) => (fileIds.has(f.id) ? [{ ...f, id: fileIds.get(f.id)! }] : []))
  const existing = new Set(current.tasks.map((t) => t.id))
  const incomingTasks = data.tasks.filter((t) => !existing.has(t.id))
  resumeSnapshot({ ...data, tasks: incomingTasks }, copy.at, false)
  return { data, files }
}

async function appendHistory(copy: Copy) {
  const states = new Map<Branch, State>()
  const counts = {
    journal: await db.revisions.where('branch').equals('journal').count(),
    configuration: await db.revisions.where('branch').equals('configuration').count(),
  }
  const known = new Set((await db.revisions.toArray()).map((r) => r.branch + r.batch))

  const written = new Set<Branch>()
  for (const row of copy.history) {
    const prev = states.get(row.branch)
    const state = row.snapshot ? structuredClone(row.snapshot) : applyPatches(prev!, row.changes)
    states.set(row.branch, state)
    if (known.has(row.branch + row.batch)) {
      written.delete(row.branch)
      continue
    }
    const first = counts[row.branch]++ % 50 === 0
    const r = { ...row }
    delete r.seq
    if (first || !prev || row.snapshot || !written.has(row.branch)) r.snapshot = structuredClone(state)
    await db.revisions.add(r)
    written.add(row.branch)
  }
  for (const [id, blob] of copy.objects) await db.objects.put({ id, blob })
}
export async function applyImport(
  expected: Journal,
  copy: Copy,
  mode: ImportMode,
  selected?: Set<string>,
) {
  const result = importPreview(expected, copy, mode, selected)
  await db.transaction('rw', stores, async () => {
    const current = await read()
    ensureSame(current, expected)
    await record(current, 'Перед импортом', '', undefined, true)
    if (mode === 'replace') {
      await appendHistory(copy)
      await db.files.clear()
    }
    await db.files.bulkPut(result.files)
    await writeCurrent(result.data)
    await record(result.data, 'Импорт JSON', '', undefined, true)
  })
}
