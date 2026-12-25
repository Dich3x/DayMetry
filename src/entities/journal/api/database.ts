import Dexie, { type EntityTable } from 'dexie'
import type { Journal } from '../model/schema'
import type { Meta } from './sync'

export const db = new Dexie('daymetry-journal') as Dexie & {
  journal: EntityTable<{ id: string; data: Journal }, 'id'>
  files: EntityTable<{ id: string; blob: Blob }, 'id'>
  sync: EntityTable<Meta & { id: string }, 'id'>
}
db.version(1).stores({ journal: 'id' })
db.version(2).stores({ sync: 'id' })
db.version(3).stores({ files: 'id' })
