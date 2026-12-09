import type { Plan } from '../db'
import { DEFAULT_WALL_HEIGHT_METERS, emptyModel, type PlanModel, type PlanSize } from './types'

/** Ce qu'il faut d'un plan pour savoir à quel étage il est. */
export type FloorPlan = Pick<Plan, 'id' | 'name' | 'width' | 'height' | 'model' | 'floorOf' | 'floorOffset' | 'createdAt'>

/** Vrai si suivre « étage au-dessus de » depuis ce plan revient sur lui-même. */
function inLoop(plans: FloorPlan[], id: number): boolean {
  const seen = new Set<number>()
  let current = plans.find((p) => p.id === id)
  while (current?.floorOf !== undefined) {
    if (current.floorOf === id) return true
    if (seen.has(current.id)) return false // boucle plus haut, qui ne passe pas par ce plan
    seen.add(current.id)
    current = plans.find((p) => p.id === current?.floorOf)
  }
  return false
}

/** Plan juste en dessous, s'il existe et que le lien ne forme pas de boucle. */
function below<P extends FloorPlan>(plans: P[], plan: P): P | undefined {
  if (plan.floorOf === undefined || inLoop(plans, plan.id)) return undefined
  return plans.find((p) => p.id === plan.floorOf)
}

/** Plan juste au-dessus : le plus ancien qui se déclare étage de celui-ci. */
function above<P extends FloorPlan>(plans: P[], plan: P): P | undefined {
  return plans
    .filter((p) => p.id !== plan.id && below(plans, p)?.id === plan.id)
    .sort((a, b) => a.createdAt - b.createdAt)[0]
}

/** Niveau d'un plan : 0 pour le rez (ou un plan seul), 1 pour l'étage au-dessus, etc. */
export function levelOf(plans: FloorPlan[], planId: number): number {
  let current = plans.find((p) => p.id === planId)
  let level = 0
  const seen = new Set<number>()
  while (current && !seen.has(current.id)) {
    seen.add(current.id)
    current = below(plans, current)
    if (current) level++
  }
  return level
}

/** Pile d'étages qui contient ce plan, du rez vers le haut. */
export function stackOf<P extends FloorPlan>(plans: P[], planId: number): P[] {
  let base = plans.find((p) => p.id === planId)
  if (!base) return []
  const seen = new Set<number>([base.id])
  for (let next = below(plans, base); next && !seen.has(next.id); next = below(plans, next)) {
    seen.add(next.id)
    base = next
  }
  const stack = [base]
  const inStack = new Set<number>([base.id])
  for (let next = above(plans, base); next && !inStack.has(next.id); next = above(plans, next)) {
    inStack.add(next.id)
    stack.push(next)
  }
  return stack
}

/** Vrai si le plan `planId` peut être déclaré étage au-dessus de `belowId` sans créer de boucle. */
export function canStackOn(plans: FloorPlan[], planId: number, belowId: number): boolean {
  if (planId === belowId) return false
  // belowId ne doit pas déjà se trouver au-dessus de planId
  const seen = new Set<number>()
  let current = plans.find((p) => p.id === belowId)
  while (current && !seen.has(current.id)) {
    if (current.id === planId) return false
    seen.add(current.id)
    current = plans.find((p) => p.id === current?.floorOf)
  }
  return plans.some((p) => p.id === belowId)
}

/** Un niveau à dessiner : le plan, la taille d'image et la maquette à utiliser, et sa hauteur de pose (mètres). */
export interface StackLevel<P extends FloorPlan = FloorPlan> {
  plan: P
  size: PlanSize
  model: PlanModel
  offsetY: number
  /** Décalage horizontal (mètres) par rapport au rez : x vers la droite, z vers le bas du plan. */
  shift: { x: number; z: number }
}

/** Convertit un décalage en mètres en pourcentages de l'image (largeur de la maison = `widthMeters`). */
export function offsetToPercent(offset: { x: number; z: number }, size: PlanSize, widthMeters: number): { x: number; y: number } {
  const mpp = widthMeters / size.width
  return { x: (offset.x / (size.width * mpp)) * 100, y: (offset.z / (size.height * mpp)) * 100 }
}

/**
 * Niveaux à dessiner en 3D : chaque étage reprend la taille d'image et la largeur en mètres du rez
 * (images de même échelle), et se pose sur la hauteur des murs des niveaux en dessous.
 */
export function stackLevels<P extends FloorPlan>(stack: P[]): StackLevel<P>[] {
  const base = stack[0]
  if (!base) return []
  const baseModel = base.model ?? emptyModel()
  const size = { width: base.width, height: base.height }
  let offsetY = 0
  let shift = { x: 0, z: 0 }
  return stack.map((plan, i) => {
    const own = plan.model ?? emptyModel()
    const model = i === 0 ? own : { ...own, widthMeters: baseModel.widthMeters }
    if (i > 0) shift = { x: shift.x + (plan.floorOffset?.x ?? 0), z: shift.z + (plan.floorOffset?.z ?? 0) }
    const level = { plan, size, model, offsetY, shift }
    offsetY += own.wallHeightMeters ?? DEFAULT_WALL_HEIGHT_METERS
    return level
  })
}
