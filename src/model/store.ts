import { db } from '../db'
import type { PlanModel } from './types'

/** Enregistre la maquette d'un plan (champ `model` du plan). */
export async function saveModel(planId: number, model: PlanModel): Promise<void> {
  await db.plans.update(planId, { model })
}

/** Déclare ce plan comme l'étage au-dessus de `belowId` (ou le détache avec `undefined`). */
export async function saveFloorOf(planId: number, belowId: number | undefined): Promise<void> {
  await db.plans.update(planId, { floorOf: belowId })
}

/** Enregistre le décalage (mètres) de cet étage par rapport au plan du dessous. */
export async function saveFloorOffset(planId: number, offset: { x: number; z: number }): Promise<void> {
  await db.plans.update(planId, { floorOffset: offset })
}
