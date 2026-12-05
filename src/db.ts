import Dexie, { type EntityTable } from 'dexie'

export interface Plan {
  id: number
  name: string
  image: Blob
  width: number
  height: number
  createdAt: number
}

// Base de données stockée dans le navigateur du GSM (IndexedDB)
export const db = new Dexie('petits-travaux') as Dexie & {
  plans: EntityTable<Plan, 'id'>
}

db.version(1).stores({
  plans: '++id, createdAt',
})
