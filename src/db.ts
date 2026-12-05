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

export interface Step {
  id: number
  taskId: number
  text: string
  done: boolean
}

// Base de données stockée dans le navigateur du GSM (IndexedDB)
export const db = new Dexie('petits-travaux') as Dexie & {
  plans: EntityTable<Plan, 'id'>
  tasks: EntityTable<Task, 'id'>
  steps: EntityTable<Step, 'id'>
}

db.version(1).stores({
  plans: '++id, createdAt',
})

db.version(2).stores({
  plans: '++id, createdAt',
  tasks: '++id, planId',
})

db.version(3).stores({
  plans: '++id, createdAt',
  tasks: '++id, planId',
  steps: '++id, taskId',
})

/** Supprime une tâche et ses étapes. */
export function deleteTask(taskId: number) {
  return db.transaction('rw', db.tasks, db.steps, async () => {
    await db.steps.where('taskId').equals(taskId).delete()
    await db.tasks.delete(taskId)
  })
}

/** Supprime un plan, ses tâches et leurs étapes. */
export function deletePlan(planId: number) {
  return db.transaction('rw', db.plans, db.tasks, db.steps, async () => {
    const ids = await db.tasks.where('planId').equals(planId).primaryKeys()
    await db.steps.where('taskId').anyOf(ids).delete()
    await db.tasks.where('planId').equals(planId).delete()
    await db.plans.delete(planId)
  })
}
