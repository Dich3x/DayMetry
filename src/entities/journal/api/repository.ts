import { schema, validate, type Journal } from '../model/schema'
import { today } from '../model/day'
import { examples } from '../model/examples'
import { exchange } from './sync'
import { useLiveQuery } from 'dexie-react-hooks'
import { activities, metrics } from '../model/activities'
import { db, demo } from './database'
export { demo, mode } from './database'

const seed = () =>
  schema.parse(
    demo ? { plans: examplePlans(), ...examples() } : { entries: [], values: metrics.map(() => null) },
  )
async function read() {
  const row = await db.journal.get('current')
  return row ? schema.parse(row.data) : seed()
}
export function useJournal() {
  return useLiveQuery(read, [], undefined)
}
export async function update(change: (data: Journal) => void) {
  await commit(change)
}
export type StoredFile = { id: string; blob: Blob }
export async function commit(
  change: (data: Journal) => void,
  files?: { put?: StoredFile[]; remove?: string[] },
) {
  try {
    const stores = files ? [db.journal, db.sync, db.files] : [db.journal, db.sync]
    await db.transaction('rw', stores, async () => {
      const data = await read()
      change(data)
      await db.journal.put({ id: 'current', data: schema.parse(data) })
      if (files?.remove?.length) await db.files.bulkDelete(files.remove)
      if (files?.put?.length) await db.files.bulkPut(files.put)
      const meta = await db.sync.get('state')
      if (meta) await db.sync.update('state', { pending: crypto.randomUUID() })
    })
  } catch (err) {
    console.error(err)
    alert('Запись не сохранена. Проверьте данные и доступное место.')
    throw err
  }
}
function examplePlans() {
  return [3, 4, 2].map((index, i) => ({
    name: activities[index].title,
    id: 'demo-' + i,
    task: '',
    habit: false,
    repeat: 'Один раз',
    start: [450, 525, 615][i],
    minutes: [30, 75, 90][i],
    date: today(),
    done: [],
    skip: [],
  }))
}

export function useSyncState() {
  return useLiveQuery(() => db.sync.get('state'))
}
export async function connect(endpoint?: string) {
  if (demo) return
  if (!endpoint) {
    await db.sync.delete('state')
    return
  }
  await db.sync.put({ id: 'state', endpoint, base: null, pending: crypto.randomUUID() })
}
export async function resolveConflict(remote: boolean) {
  await db.transaction('rw', db.sync, db.journal, async () => {
    const state = await db.sync.get('state')
    if (!state?.conflict) return
    if (remote) await db.journal.put({ id: 'current', data: validate(state.conflict.data) })
    await db.sync.update('state', {
      base: state.conflict.revision,
      pending: remote ? undefined : crypto.randomUUID(),
      conflict: undefined,
    })
  })
}
let busy = false
export async function synchronize() {
  if (demo || busy || !navigator.onLine) return
  busy = true
  try {
    const { meta, data } = await db.transaction('r', db.sync, db.journal, async () => ({
      meta: await db.sync.get('state'),
      data: await read(),
    }))
    if (!meta || meta.conflict) return
    try {
      const result = await exchange(meta, data)
      const remote = validate(result.data)
      await db.transaction('rw', db.sync, db.journal, async () => {
        const current = await db.sync.get('state')
        if (
          !current ||
          current.endpoint !== meta.endpoint ||
          current.base !== meta.base ||
          current.conflict
        )
          return
        if (result.conflict) {
          await db.sync.update('state', { conflict: { revision: result.revision, data: remote } })
          return
        }
        const changed = current.pending !== meta.pending
        if (changed && !meta.pending) return
        if (!changed && result.revision !== meta.base)
          await db.journal.put({ id: 'current', data: remote })
        await db.sync.update('state', {
          base: result.revision,
          at: Date.now(),
          error: undefined,
          pending: changed ? current.pending : undefined,
        })
      })
    } catch {
      await db.sync.update('state', {
        error: 'Сервер недоступен или ответ не соответствует формату. Повторим автоматически.',
      })
    }
  } finally {
    busy = false
  }
}
