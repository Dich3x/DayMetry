import Dexie from 'dexie'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './database'
import { schema, validate, type Journal } from '../model/schema'
import { today } from '../model/day'
import { attachments } from '../model/documents'
import {
  branches,
  configuration,
  joinBranches,
  journalPart,
  logSchema,
  resumeSnapshot,
  type Branch,
} from '../model/branches'
import { projectState, differences, replay, point, type Revision } from '../model/revisions'

export const stores = [db.journal, db.files, db.objects, db.revisions, db.sync, db.clock]
export async function read() {
  const row = await db.journal.get('current')
  const d = schema.parse(row ? row.data : { entries: [] })
  d.theme ??= schema.in.shape.theme.catch('system').parse(localStorage.getItem('theme'))
  return d
}
export function ensureSame(d: Journal, expected: Journal) {
  if (JSON.stringify(d) !== JSON.stringify(expected))
    throw Error('Дневник изменён в другой вкладке. Повторите просмотр.')
}
export async function digest(value: Blob | string) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : await value.arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
async function rememberFiles(d: Journal) {
  const files: Record<string, string> = Object.create(null)
  for (const file of attachments(d.projectPages)) {
    const stored = await db.files.get(file.id)
    if (!stored) continue
    if (stored.blob.size !== file.size) throw Error('Неверный размер вложения')
    const hash = stored.hash ?? (await Dexie.waitFor(digest(stored.blob)))
    if (!stored.hash) await db.files.update(file.id, { hash })
    if (!(await db.objects.get(hash))) await db.objects.put({ id: hash, blob: stored.blob })
    files[file.id] = hash
  }
  return files
}
// All calls run inside the same IndexedDB transaction as the corresponding state change.
export async function record(
  d: Journal,
  title: string,
  description = '',
  selected: readonly Branch[] = branches,
  force = false,
) {
  const batch = crypto.randomUUID(),
    at = Date.now()
  for (const branch of selected) {
    const query = db.revisions.where('branch').equals(branch)
    const count = await query.count()
    const rows = await query.reverse().limit(50).toArray()
    const prev = replay(rows.reverse(), branch)
    if (count && !prev) throw Error('Нет базового снимка')
    const state = projectState(d, branch, branch === 'configuration' ? await rememberFiles(d) : {})
    const changes = prev ? differences(prev, state) : []
    if (prev && !changes.length && !force) continue
    await db.revisions.add({
      batch,
      at,
      branch,
      title,
      description,
      changes,
      ...(count % 50 === 0 ? { snapshot: state } : {}),
    })
  }
}
export async function prepare(d: Journal, editing = true) {
  const date = today(new Date(), d.timeZone)
  const clock = await db.clock.get('current')
  if (clock?.reset && editing) {
    if (!(await db.revisions.count())) await record(d, 'Начальный снимок')
    else await record(d, 'Начальный снимок', '', ['journal'])
    await db.clock.update('current', { reset: false })
  }
  if (clock?.date === date) return
  await record(d, clock ? 'Итоги дня' : 'Начальный снимок')
  await db.clock.put({ ...clock, id: 'current', date, reset: false })
}
export function dailySnapshot() {
  return db.transaction('rw', stores, async () => prepare(await read(), false))
}
export function createCommit(title: string, description: string, selected: Branch[]) {
  if (!title.trim()) throw Error('Укажите название коммита.')
  return db.transaction('rw', stores, async () =>
    record(await read(), title.trim(), description.trim(), selected, true),
  )
}
export function useRevisions() {
  return useLiveQuery(() => db.revisions.toArray(), [])
}
export function useRevisionCount() {
  return useLiveQuery(
    async () => ({
      journal: await db.revisions.where('branch').equals('journal').count(),
      total: await db.revisions.count(),
    }),
    [],
  )
}
export const eraseText = { journal: 'УДАЛИТЬ ДНЕВНИК', all: 'УДАЛИТЬ ВСЕ ДАННЫЕ' }
export async function clearDiary(
  expected: Journal,
  mode: keyof typeof eraseText,
  text: string,
  count: number,
) {
  if (text !== eraseText[mode]) throw Error('Введите фразу подтверждения полностью.')
  await db.transaction('rw', stores, async () => {
    const current = await read()
    ensureSame(current, expected)
    if (count !== (await db.revisions.count()))
      throw Error('История изменилась. Откройте подтверждение заново.')
    await db.sync.clear()
    const data =
      mode === 'all'
        ? schema.parse({ entries: [], theme: 'system' })
        : resumeSnapshot(configuration(current), 0)
    if (mode === 'all') {
      await db.revisions.clear()
      await db.objects.clear()
      await db.files.clear()
    } else await db.revisions.where('branch').equals('journal').delete()
    await db.journal.clear()
    await db.journal.put({ id: 'current', data })
    await db.clock.put({
      id: 'current',
      date: today(new Date(), data.timeZone),
      reset: true,
      generation: crypto.randomUUID(),
    })
  })
  for (const key of ['daymetry-dismissed', 'daymetry-morning-notified', 'daymetry-evening-notified'])
    localStorage.removeItem(key)
  if (mode === 'all') {
    localStorage.removeItem('daymetry-mode')
    localStorage.removeItem('theme')
  }
}

export async function writeCurrent(data: Journal) {
  await db.journal.put({ id: 'current', data: validate(data) })
  await db.sync.update('state', { pending: crypto.randomUUID() })
}
export function previewRestore(d: Journal, rows: Revision[], row: Revision, both: boolean) {
  const at = point(rows, row)
  const journal = both || row.branch === 'journal'
  const config = both || row.branch === 'configuration'
  const j = journal ? replay(rows, 'journal', at) : undefined
  const c = config ? replay(rows, 'configuration', at) : undefined
  if ((journal && !j) || (config && !c)) throw Error('Вторая ветка на эту дату недоступна.')
  const next = joinBranches(c ? validate(c) : configuration(d), j ? logSchema.parse(j) : journalPart(d))
  const savedAt = rows.findLast((r) => r.branch === 'journal' && r.seq! <= at)?.at ?? row.at
  return {
    next: resumeSnapshot(next, savedAt, journal),
    files: c?.files as Record<string, string> | undefined,
  }
}
export async function restoreVersion(expected: Journal, row: Revision, both: boolean) {
  await db.transaction('rw', stores, async () => {
    const d = await read()
    ensureSame(d, expected)
    const rows = await db.revisions.toArray()
    const source = rows.find((r) => r.seq === row.seq && r.batch === row.batch)
    if (!source) throw Error('Не найдена версия.')
    const { next, files } = previewRestore(d, rows, source, both)
    await record(d, 'Перед восстановлением', '', branches, true)
    if (files) {
      await db.files.clear()
      for (const [id, hash] of Object.entries(files)) {
        const stored = await db.objects.get(hash)
        if (!stored) throw Error('Не найдено вложение из истории.')
        await db.files.put({ id, hash, blob: stored.blob })
      }
    }
    await writeCurrent(next)
    await record(
      next,
      'Восстановление версии №' + source.seq,
      '',
      both ? branches : [source.branch],
      true,
    )
  })
}
