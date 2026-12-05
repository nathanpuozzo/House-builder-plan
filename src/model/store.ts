import { db } from '../db'
import type { PlanModel } from './types'

/** Enregistre la maquette d'un plan (champ `model` du plan). */
export async function saveModel(planId: number, model: PlanModel): Promise<void> {
  await db.plans.update(planId, { model })
}
