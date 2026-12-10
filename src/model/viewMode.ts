import type { PlanModel } from './types'

/** Vue montrée à l'ouverture d'un plan : la 3D dès qu'il y a des murs, sinon l'image. */
export function startMode(model: PlanModel | undefined): 'view3d' | 'plan' {
  return model && model.walls.length > 0 ? 'view3d' : 'plan'
}
