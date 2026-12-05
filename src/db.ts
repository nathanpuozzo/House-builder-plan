import Dexie, { type EntityTable } from 'dexie'

export interface Plan {
  id: number
  name: string
  image: Blob
  width: number
  height: number
  createdAt: number
}

export interface Task {
  id: number
  planId: number
  /** Position de l'épingle en % de l'image (0–100) : reste juste quel que soit le zoom */
  x: number
  y: number
  title: string
  description: string
  createdAt: number
}

// Base de données stockée dans le navigateur du GSM (IndexedDB)
export const db = new Dexie('petits-travaux') as Dexie & {
  plans: EntityTable<Plan, 'id'>
  tasks: EntityTable<Task, 'id'>
}

db.version(1).stores({
  plans: '++id, createdAt',
})

db.version(2).stores({
  plans: '++id, createdAt',
  tasks: '++id, planId',
})

/** Supprime un plan et toutes ses tâches. */
export function deletePlan(planId: number) {
  return db.transaction('rw', db.plans, db.tasks, async () => {
    await db.tasks.where('planId').equals(planId).delete()
    await db.plans.delete(planId)
  })
}
