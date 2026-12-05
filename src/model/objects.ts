import { toPixels } from './geometry'
import type { Box } from './scene3d'
import { toWorld } from './scene3d'
import type { ModelObject, ObjectType, PlanModel, PlanSize, Point, Rotation } from './types'

/** Dimensions indicatives (mètres) : largeur (x local), profondeur (z local), hauteur. */
export const OBJECT_SPECS: Record<ObjectType, { label: string; w: number; d: number; h: number; color: string }> = {
  escalier: { label: 'Escalier', w: 1.0, d: 2.8, h: 2.5, color: '#a16207' },
  cuisine: { label: 'Cuisine', w: 2.4, d: 0.6, h: 0.9, color: '#f59e0b' },
  canape: { label: 'Canapé', w: 2.0, d: 0.9, h: 0.8, color: '#10b981' },
  tv: { label: 'TV', w: 1.2, d: 0.4, h: 0.6, color: '#1f2937' },
  table: { label: 'Table', w: 1.6, d: 0.9, h: 0.75, color: '#b45309' },
  lit: { label: 'Lit', w: 2.0, d: 1.6, h: 0.5, color: '#8b5cf6' },
  baignoire: { label: 'Baignoire', w: 1.7, d: 0.75, h: 0.55, color: '#06b6d4' },
  douche: { label: 'Douche', w: 0.9, d: 0.9, h: 0.2, color: '#38bdf8' },
  wc: { label: 'WC', w: 0.4, d: 0.7, h: 0.4, color: '#64748b' },
}

const STAIR_STEPS = 10

/** Boîtes 3D d'un objet, centré sur son point et tourné de `rotation` degrés autour de l'axe vertical. */
export function objectBoxes(obj: ModelObject, plan: PlanSize, model: PlanModel): Box[] {
  const spec = OBJECT_SPECS[obj.type]
  const center = toWorld(obj, plan, model.widthMeters)
  const rotY = (-obj.rotation * Math.PI) / 180
  const cos = Math.cos(rotY)
  const sin = Math.sin(rotY)

  /** Boîte décrite dans le repère de l'objet (lx, lz) → repère du monde. */
  const part = (lx: number, lz: number, sx: number, sy: number, sz: number, color = spec.color): Box => ({
    cx: center.x + lx * cos + lz * sin,
    cy: sy / 2,
    cz: center.z - lx * sin + lz * cos,
    sx,
    sy,
    sz,
    rotY,
    color,
  })

  switch (obj.type) {
    case 'escalier': {
      const stepDepth = spec.d / STAIR_STEPS
      return Array.from({ length: STAIR_STEPS }, (_, i) =>
        part(0, -spec.d / 2 + (i + 0.5) * stepDepth, spec.w, (spec.h * (i + 1)) / STAIR_STEPS, stepDepth),
      )
    }
    case 'canape':
      return [
        part(0, 0, spec.w, 0.45, spec.d),
        part(0, -spec.d / 2 + 0.1, spec.w, spec.h, 0.2),
      ]
    default:
      return [part(0, 0, spec.w, spec.h, spec.d)]
  }
}

export function addObject(model: PlanModel, type: ObjectType, p: Point): PlanModel {
  const obj: ModelObject = { id: model.nextId, type, x: p.x, y: p.y, rotation: 0 }
  return { ...model, nextId: model.nextId + 1, objects: [...model.objects, obj] }
}

export function rotateObject(model: PlanModel, objectId: number): PlanModel {
  return {
    ...model,
    objects: model.objects.map((o) =>
      o.id === objectId ? { ...o, rotation: ((o.rotation + 90) % 360) as Rotation } : o,
    ),
  }
}

export function removeObject(model: PlanModel, objectId: number): PlanModel {
  return { ...model, objects: model.objects.filter((o) => o.id !== objectId) }
}

/** Objet le plus proche du point touché, à moins de `radiusPx` pixels de l'image. */
export function objectAt(p: Point, objects: ModelObject[], plan: PlanSize, radiusPx: number): ModelObject | undefined {
  const px = toPixels(p, plan)
  let best: ModelObject | undefined
  let bestDistance = radiusPx
  for (const o of objects) {
    const q = toPixels(o, plan)
    const d = Math.hypot(px.x - q.x, px.y - q.y)
    if (d <= bestDistance) {
      best = o
      bestDistance = d
    }
  }
  return best
}
