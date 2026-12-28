import { schema, validate, type Journal } from '../model/schema'
import { exchange } from './sync'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './database'

import { read, stores, prepare, record } from './versions'
export function useJournal() {
  return useLiveQuery(
    () =>
      db.transaction('r', db.journal, db.clock, async () => ({
        data: await read(),
        generation: (await db.clock.get('current'))?.generation,
        existing: Boolean(await db.journal.get('current') || await db.clock.get('current')),
      })),
    [],
  )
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
    await db.transaction('rw', stores, async () => {
      const data = await read()
      await prepare(data)
      const open = data.days.at(-1)?.end === ''
      change(data)
      await db.journal.put({ id: 'current', data: schema.parse(data) })
      if (files?.remove?.length) await db.files.bulkDelete(files.remove)
      if (files?.put?.length) await db.files.bulkPut(files.put)
      if (open && data.days.at(-1)?.end) await record(schema.parse(data), 'Итоги дня')
      const meta = await db.sync.get('state')
      if (meta) await db.sync.update('state', { pending: crypto.randomUUID() })
    })
  } catch (err) {
    console.error(err)
    alert('Запись не сохранена. Проверьте данные и доступное место.')
    throw err
  }
}

export function useSyncState() {
  return useLiveQuery(() => db.sync.get('state'))
}
export async function connect(endpoint?: string) {
  if (!endpoint) {
    await db.sync.delete('state')
    return
  }
  await db.sync.put({ id: 'state', endpoint, base: null, pending: crypto.randomUUID() })
}
export async function resolveConflict(remote: boolean) {
  await db.transaction('rw', stores, async () => {
    const state = await db.sync.get('state')
    if (!state?.conflict) return
    if (remote) {
      await record(await read(), 'Перед заменой с сервера')
      await db.journal.put({ id: 'current', data: validate(state.conflict.data) })
    }
    await db.sync.update('state', {
      base: state.conflict.revision,
      pending: remote ? undefined : crypto.randomUUID(),
      conflict: undefined,
    })
  })
}
let busy = false
export async function synchronize() {
  if (busy || !navigator.onLine) return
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
      await db.transaction('rw', stores, async () => {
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
        if (!changed && result.revision !== meta.base) {
          if (!meta.pending) await record(await read(), 'Перед заменой с сервера')
          await db.journal.put({ id: 'current', data: remote })
        }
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
