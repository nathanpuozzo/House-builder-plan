import Dexie, { type EntityTable } from 'dexie'
import type { Guide } from './model/guide'
import type { PlanModel } from './model/types'

export interface Plan {
  id: number
  name: string
  image: Blob
  width: number
  height: number
  /** Maquette 3D (murs, pièces, objets) ; absente tant que rien n'a été tracé */
  model?: PlanModel
  /** Identifiant du plan juste en dessous quand ce plan est un étage (absent = rez ou plan seul) */
  floorOf?: number
  /** Décalage de cet étage par rapport au plan du dessous, en mètres (x vers la droite, z vers le bas) */
  floorOffset?: { x: number; z: number }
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
  /** Tâche sans étape marquée « terminée » à la main (ignoré dès qu'il y a des étapes) */
  doneManually?: boolean
  /** Guide de travaux créé par l'IA (non indexé) */
  guide?: Guide
  createdAt: number
}

export interface Step {
  id: number
  taskId: number
  text: string
  done: boolean
}

export interface Photo {
  id: number
  taskId: number
  /** Photo réduite (1600 px max) */
  image: Blob
  /** Miniature (300 px max) pour la galerie */
  thumb: Blob
  createdAt: number
}

/** Vignette 3D d'un plan : à part, pour que son enregistrement ne relise pas les plans (ni ne reconstruise la 3D). */
export interface Thumb {
  planId: number
  image: Blob
}

// Base de données stockée dans le navigateur du GSM (IndexedDB)
export const db = new Dexie('petits-travaux') as Dexie & {
  plans: EntityTable<Plan, 'id'>
  tasks: EntityTable<Task, 'id'>
  steps: EntityTable<Step, 'id'>
  photos: EntityTable<Photo, 'id'>
  thumbs: EntityTable<Thumb, 'planId'>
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

db.version(4).stores({
  plans: '++id, createdAt',
  tasks: '++id, planId',
  steps: '++id, taskId',
  photos: '++id, taskId',
})

db.version(5).stores({
  plans: '++id, createdAt',
  tasks: '++id, planId',
  steps: '++id, taskId',
  photos: '++id, taskId',
  thumbs: 'planId',
})

/** Supprime une tâche, ses étapes et ses photos. */
export function deleteTask(taskId: number) {
  return db.transaction('rw', db.tasks, db.steps, db.photos, async () => {
    await db.steps.where('taskId').equals(taskId).delete()
    await db.photos.where('taskId').equals(taskId).delete()
    await db.tasks.delete(taskId)
  })
}

/** Supprime un plan, ses tâches, leurs étapes et leurs photos. */
export function deletePlan(planId: number) {
  return db.transaction('rw', [db.plans, db.tasks, db.steps, db.photos, db.thumbs], async () => {
    await db.thumbs.delete(planId)
    const ids = await db.tasks.where('planId').equals(planId).primaryKeys()
    await db.steps.where('taskId').anyOf(ids).delete()
    await db.photos.where('taskId').anyOf(ids).delete()
    await db.tasks.where('planId').equals(planId).delete()
    await db.plans.delete(planId)
  })
}
