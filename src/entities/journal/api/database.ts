import Dexie, { type EntityTable } from 'dexie'
import type { Journal } from '../model/schema'
import type { Meta } from './sync'
export const demo = globalThis.localStorage?.getItem('profile') !== 'personal'
export const mode = demo ? 'Демо-режим' : 'Личный дневник'
export const db = new Dexie('daymetry-' + (demo ? 'demo' : 'personal')) as Dexie & {
  journal: EntityTable<{ id: string; data: Journal }, 'id'>
  files: EntityTable<{ id: string; blob: Blob }, 'id'>
  sync: EntityTable<Meta & { id: string }, 'id'>
}
db.version(1).stores({ journal: 'id' })
db.version(2).stores({ sync: 'id' })
db.version(3).stores({ files: 'id' })
