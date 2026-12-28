import Dexie, { type EntityTable } from 'dexie'
import type { Journal } from '../model/schema'
import type { Revision } from '../model/revisions'
import type { Meta } from './sync'

export const db = new Dexie('daymetry-journal') as Dexie & {
  journal: EntityTable<{ id: string; data: Journal }, 'id'>
  files: EntityTable<{ id: string; blob: Blob; hash?: string }, 'id'>
  clock: EntityTable<{ id: string; date: string; generation?: string; reset?: boolean }, 'id'>
  revisions: EntityTable<Revision, 'seq'>
  objects: EntityTable<{ id: string; blob: Blob }, 'id'>
  sync: EntityTable<Meta & { id: string }, 'id'>
}
db.version(1).stores({ journal: 'id' })
db.version(2).stores({ sync: 'id' })
db.version(3).stores({ files: 'id' })
db.version(4).stores({ clock: 'id', revisions: '++seq,branch', objects: 'id' })
