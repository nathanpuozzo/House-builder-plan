import { toPixels } from './geometry'
import { pointInPolygon } from './rooms'
import type { Box } from './scene3d'
import { toWorld } from './scene3d'
import type { ModelObject, ObjectType, PlanModel, PlanSize, Point, Room, Rotation } from './types'

/** Dimensions indicatives (mètres) : largeur (x local), profondeur (z local), hauteur. */
export const OBJECT_SPECS: Record<ObjectType, { label: string; w: number; d: number; h: number; color: string }> = {
  escalier: { label: 'Escalier', w: 1.0, d: 2.8, h: 2.5, color: '#a16207' },
  tremie: { label: 'Trémie', w: 1.0, d: 2.0, h: 1.0, color: '#9ca3af' },
  rambarde: { label: 'Rambarde', w: 1.5, d: 0.06, h: 1.0, color: '#6b7280' },
  cuisine: { label: 'Cuisine', w: 2.4, d: 0.6, h: 0.9, color: '#f59e0b' },
  'plan-travail': { label: 'Plan de travail', w: 1.2, d: 0.6, h: 0.9, color: '#5b5f66' },
  evier: { label: 'Évier', w: 0.8, d: 0.6, h: 0.9, color: '#5b5f66' },
  taque: { label: 'Taque de cuisson', w: 0.8, d: 0.6, h: 0.9, color: '#5b5f66' },
  colonne: { label: 'Colonne armoire', w: 0.6, d: 0.6, h: 2.1, color: '#f3ead8' },
  frigo: { label: 'Frigo', w: 0.6, d: 0.6, h: 2.1, color: '#d5d9dd' },
  canape: { label: 'Canapé', w: 2.0, d: 0.9, h: 0.8, color: '#10b981' },
  tv: { label: 'TV', w: 1.2, d: 0.4, h: 0.6, color: '#1f2937' },
  table: { label: 'Table', w: 1.6, d: 0.9, h: 0.75, color: '#b45309' },
  lit: { label: 'Lit', w: 2.0, d: 1.6, h: 0.5, color: '#8b5cf6' },
  baignoire: { label: 'Baignoire', w: 1.7, d: 0.75, h: 0.55, color: '#06b6d4' },
  douche: { label: 'Douche', w: 0.9, d: 0.9, h: 0.2, color: '#38bdf8' },
  wc: { label: 'WC', w: 0.4, d: 0.7, h: 0.4, color: '#64748b' },
  'meuble-tv': { label: 'Meuble TV', w: 1.6, d: 0.45, h: 0.5, color: '#92400e' },
  commode: { label: 'Commode', w: 1.0, d: 0.5, h: 0.85, color: '#b45309' },
  'table-basse': { label: 'Table basse', w: 1.0, d: 0.55, h: 0.4, color: '#a16207' },
  bureau: { label: 'Bureau', w: 1.4, d: 0.7, h: 0.75, color: '#78350f' },
  etagere: { label: 'Étagère', w: 0.8, d: 0.3, h: 1.8, color: '#92400e' },
  lampe: { label: 'Lampe', w: 0.3, d: 0.3, h: 0.5, color: '#fde047' },
  plante: { label: 'Plante', w: 0.4, d: 0.4, h: 0.8, color: '#16a34a' },
}

/** Meubles dont le dessus est plat : on peut y poser des objets. */
const SUPPORTS: ObjectType[] = ['cuisine', 'plan-travail', 'evier', 'taque', 'table', 'lit', 'meuble-tv', 'commode', 'table-basse', 'bureau', 'etagere']
/** Objets qui se posent sur un meuble quand leur centre est au-dessus. */
const STACKABLE: ObjectType[] = ['tv', 'lampe', 'plante']

export const isSupport = (type: ObjectType): boolean => SUPPORTS.includes(type)
export const isStackable = (type: ObjectType): boolean => STACKABLE.includes(type)

/**
 * Hauteur (m) à laquelle un objet est posé : le dessus du meuble le plus haut sous son centre, sinon le sol.
 * Un seul niveau : un meuble reste toujours au sol, et seuls les petits objets se posent dessus.
 */
/** Taille réelle d'un objet : celle du modèle, remplacée par les valeurs réglées par l'utilisateur. */
export function effectiveSize(obj: Pick<ModelObject, 'type' | 'size'>): { w: number; d: number; h: number } {
  const spec = OBJECT_SPECS[obj.type]
  return { w: obj.size?.w ?? spec.w, d: obj.size?.d ?? spec.d, h: obj.size?.h ?? spec.h }
}

export function elevationOf(obj: ModelObject, plan: PlanSize, model: PlanModel): number {
  if (!isStackable(obj.type)) return 0
  const here = toWorld(obj, plan, model.widthMeters)
  let top = 0
  for (const other of model.objects) {
    if (other.id === obj.id || !isSupport(other.type)) continue
    const spec = effectiveSize(other)
    const c = toWorld(other, plan, model.widthMeters)
    const dx = here.x - c.x
    const dz = here.z - c.z
    const a = (other.rotation * Math.PI) / 180
    // repère du meuble (inverse de la rotation appliquée à ses boîtes)
    const lx = dx * Math.cos(-a) - dz * Math.sin(-a)
    const lz = dx * Math.sin(-a) + dz * Math.cos(-a)
    if (Math.abs(lx) <= spec.w / 2 && Math.abs(lz) <= spec.d / 2) top = Math.max(top, spec.h)
  }
  return top
}

const STAIR_STEPS = 10

/** Boîtes 3D d'un objet, centré sur son point et tourné de `rotation` degrés autour de l'axe vertical. */
export function objectBoxes(obj: ModelObject, plan: PlanSize, model: PlanModel): Box[] {
  const spec = { ...OBJECT_SPECS[obj.type], ...effectiveSize(obj) }
  const center = toWorld(obj, plan, model.widthMeters)
  const rotY = (-obj.rotation * Math.PI) / 180
  const cos = Math.cos(rotY)
  const sin = Math.sin(rotY)

  /** Boîte décrite dans le repère de l'objet (lx, lz) → repère du monde. */
  const lift = elevationOf(obj, plan, model)
  const part = (lx: number, lz: number, sx: number, sy: number, sz: number, color = spec.color, y0 = 0): Box => ({
    cx: center.x + lx * cos + lz * sin,
    cy: lift + y0 + sy / 2,
    cz: center.z - lx * sin + lz * cos,
    sx,
    sy,
    sz,
    rotY,
    color,
  })

  /** Façade : une porte tous les 60 cm environ, avec poignée, séparées par un joint. */
  const fronts = (handleY: number, doorHeight: number) => {
    const count = Math.max(1, Math.round(spec.w / 0.6))
    const door = spec.w / count
    return Array.from({ length: count }, (_, i) => {
      const x = -spec.w / 2 + (i + 0.5) * door
      const handle = part(x, spec.d / 2, Math.min(0.2, door / 2), 0.03, 0.02, '#9aa0a6', handleY)
      return i === 0 ? [handle] : [handle, part(x - door / 2, spec.d / 2 - 0.01, 0.012, doorHeight, 0.012, '#c9b08a', 0.05)]
    }).flat()
  }
  /** Meuble bas surmonté de son plan de travail. */
  const counter = () => [
    part(0, 0, spec.w, spec.h - 0.05, spec.d - 0.02, '#f3ead8'),
    part(0, 0, spec.w, 0.03, spec.d, spec.color, spec.h - 0.05),
    ...fronts(spec.h - 0.2, spec.h - 0.15),
  ]

  switch (obj.type) {
    case 'plan-travail':
      return counter()
    case 'evier': {
      const basin = Math.min(0.5, spec.w - 0.1)
      return [
        ...counter(),
        part(0, 0.03, basin, 0.02, spec.d - 0.22, '#8b9299', spec.h - 0.02),
        part(0, -spec.d / 2 + 0.07, 0.04, 0.25, 0.04, '#c9ced3', spec.h - 0.02),
        part(0, -spec.d / 2 + 0.14, 0.04, 0.03, 0.16, '#c9ced3', spec.h + 0.2),
      ]
    }
    case 'taque': {
      const plate = Math.min(0.6, spec.w - 0.1)
      const ring = (sx: number, sz: number) =>
        part((sx * plate) / 4, (sz * (spec.d - 0.1)) / 4, plate / 4, 0.005, plate / 4, '#6b7280', spec.h - 0.005)
      return [
        ...counter(),
        part(0, 0, plate, 0.015, spec.d - 0.1, '#2b2d33', spec.h - 0.02),
        ring(-1, -1),
        ring(1, -1),
        ring(-1, 1),
        ring(1, 1),
      ]
    }
    case 'colonne':
      return [part(0, 0, spec.w, spec.h, spec.d - 0.02), ...fronts(spec.h / 2, spec.h - 0.1)]
    case 'frigo':
      return [
        part(0, 0, spec.w, spec.h, spec.d - 0.02),
        part(0, spec.d / 2 - 0.01, spec.w - 0.02, 0.015, 0.012, '#555963', spec.h * 0.4),
        part(-spec.w / 2 + 0.08, spec.d / 2, 0.03, spec.h * 0.25, 0.02, '#555963', spec.h * 0.5),
        part(-spec.w / 2 + 0.08, spec.d / 2, 0.03, spec.h * 0.2, 0.02, '#555963', spec.h * 0.15),
      ]
    case 'escalier': {
      const stepDepth = spec.d / STAIR_STEPS
      return Array.from({ length: STAIR_STEPS }, (_, i) =>
        part(0, -spec.d / 2 + (i + 0.5) * stepDepth, spec.w, (spec.h * (i + 1)) / STAIR_STEPS, stepDepth),
      )
    }
    case 'tremie': {
      // le trou n'a pas de rambarde (objet « Rambarde » à part) : juste un liseré au ras du sol
      const edge = 0.04
      const color = '#6b7280'
      return [
        part(0, -spec.d / 2 + edge / 2, spec.w, 0.03, edge, color),
        part(0, spec.d / 2 - edge / 2, spec.w, 0.03, edge, color),
        part(-spec.w / 2 + edge / 2, 0, edge, 0.03, spec.d, color),
        part(spec.w / 2 - edge / 2, 0, edge, 0.03, spec.d, color),
      ]
    }
    case 'rambarde': {
      const post = 0.06
      const bar = 0.04
      const rail = spec.color
      return [
        part(-spec.w / 2 + post / 2, 0, post, spec.h, post, rail),
        part(spec.w / 2 - post / 2, 0, post, spec.h, post, rail),
        part(0, 0, spec.w, bar, bar, rail, spec.h - bar),
        part(0, 0, spec.w, bar, bar, rail, spec.h * 0.45),
      ]
    }
    case 'canape': {
      const arm = 0.2
      return [
        part(0, 0, spec.w, 0.45, spec.d),
        part(0, -spec.d / 2 + 0.1, spec.w, spec.h, 0.2),
        part(-spec.w / 2 + arm / 2, 0.1, arm, 0.65, spec.d - 0.2, '#b98a63'),
        part(spec.w / 2 - arm / 2, 0.1, arm, 0.65, spec.d - 0.2, '#b98a63'),
      ]
    }
    case 'tv':
      return [
        part(0, 0, spec.w, spec.h - 0.15, 0.05, '#2b2d33', 0.15),
        part(0, 0, 0.1, 0.12, 0.05, '#555963', 0.03),
        part(0, 0, 0.45, 0.03, spec.d * 0.6, '#555963'),
      ]
    case 'lit':
      return [
        part(0, 0, spec.w, 0.22, spec.d, '#a9774a'),
        part(0, 0.04, spec.w - 0.1, 0.16, spec.d - 0.1, '#f4efe6', 0.22),
        part(0, -spec.d / 2 + 0.04, spec.w, spec.h, 0.08, '#8d5f38'),
        part(-spec.w / 4, -spec.d / 2 + 0.4, 0.6, 0.1, 0.35, '#ffffff', 0.38),
        part(spec.w / 4, -spec.d / 2 + 0.4, 0.6, 0.1, 0.35, '#ffffff', 0.38),
      ]
    case 'table-basse': {
      const legW = 0.05
      const lx = spec.w / 2 - legW / 2 - 0.03
      const lz = spec.d / 2 - legW / 2 - 0.03
      const leg = (sx: number, sz: number) => part(sx * lx, sz * lz, legW, spec.h - 0.05, legW, '#7a5a3c')
      return [part(0, 0, spec.w, 0.05, spec.d, spec.color, spec.h - 0.05), leg(-1, -1), leg(1, -1), leg(-1, 1), leg(1, 1)]
    }
    case 'etagere': {
      const post = 0.03
      const shelves = [0, 0.45, 0.9, 1.35].map((y) => part(0, 0, spec.w - 2 * post, 0.03, spec.d, spec.color, y))
      return [
        part(-spec.w / 2 + post / 2, 0, post, spec.h, spec.d),
        part(spec.w / 2 - post / 2, 0, post, spec.h, spec.d),
        part(0, -spec.d / 2 + 0.01, spec.w - 2 * post, spec.h, 0.02, '#a8845c'),
        ...shelves,
        part(0, 0, spec.w, 0.03, spec.d, spec.color, spec.h - 0.03),
      ]
    }
    case 'table': {
      const lx = spec.w / 2 - 0.08
      const lz = spec.d / 2 - 0.08
      const leg = (sx: number, sz: number) => part(sx * lx, sz * lz, 0.07, spec.h - 0.05, 0.07, '#8a5a2b')
      return [part(0, 0, spec.w, 0.05, spec.d, spec.color, spec.h - 0.05), leg(-1, -1), leg(1, -1), leg(-1, 1), leg(1, 1)]
    }
    case 'cuisine':
      return [
        part(0, 0, spec.w, 0.85, spec.d - 0.02, '#f3ead8'),
        part(0, 0, spec.w, 0.03, spec.d, '#5b5f66', 0.85),
        part(-spec.w / 4, 0.02, 0.5, 0.02, spec.d - 0.22, '#c9ced3', 0.88),
        part(spec.w / 4, 0.02, 0.5, 0.02, spec.d - 0.22, '#2b2d33', 0.88),
        part(-spec.w / 4, spec.d / 2 + 0.01, 0.2, 0.03, 0.03, '#9aa0a6', 0.7),
        part(spec.w / 4, spec.d / 2 + 0.01, 0.2, 0.03, 0.03, '#9aa0a6', 0.7),
      ]
    case 'baignoire':
      return [
        part(0, 0, spec.w, 0.15, spec.d, '#f4f6f7'),
        part(0, -spec.d / 2 + 0.05, spec.w, spec.h - 0.15, 0.1, '#f4f6f7', 0.15),
        part(0, spec.d / 2 - 0.05, spec.w, spec.h - 0.15, 0.1, '#f4f6f7', 0.15),
        part(-spec.w / 2 + 0.05, 0, 0.1, spec.h - 0.15, spec.d - 0.2, '#f4f6f7', 0.15),
        part(spec.w / 2 - 0.05, 0, 0.1, spec.h - 0.15, spec.d - 0.2, '#f4f6f7', 0.15),
        part(0, 0, spec.w - 0.2, 0.01, spec.d - 0.2, '#7fd3e8', 0.4),
        part(-spec.w / 2 + 0.25, -spec.d / 2 + 0.05, 0.05, 0.15, 0.05, '#9aa0a6', spec.h),
      ]
    case 'douche':
      return [
        part(0, 0, spec.w, 0.08, spec.d, '#e9edf0'),
        part(0, 0, 0.12, 0.01, 0.12, '#555963', 0.08),
        part(-spec.w / 2 + 0.06, -spec.d / 2 + 0.06, 0.04, 1.8, 0.04, '#9aa0a6', 0.08),
        part(-spec.w / 2 + 0.2, -spec.d / 2 + 0.12, 0.25, 0.04, 0.15, '#9aa0a6', 1.85),
        part(0, spec.d / 2 - 0.01, spec.w, 0.2, 0.02, '#bfe6f5', 0.08),
      ]
    case 'wc':
      return [
        part(0, -spec.d / 2 + 0.1, 0.38, 0.4, 0.2, '#f4f6f7', 0.4),
        part(0, 0.1, 0.3, 0.4, 0.38, '#f4f6f7'),
        part(0, 0.12, 0.38, 0.03, 0.44, '#e5e7eb', 0.4),
      ]
    case 'bureau':
      return [
        part(0, 0, spec.w, 0.04, spec.d, spec.color, 0.71),
        part(-spec.w / 2 + 0.2, 0, 0.4, 0.71, spec.d - 0.05, '#92400e'),
        part(spec.w / 2 - 0.04, 0, 0.04, 0.71, spec.d - 0.05, '#92400e'),
        part(0.1, -0.1, 0.2, 0.02, 0.15, '#555963', 0.75),
        part(0.1, -0.1, 0.04, 0.12, 0.04, '#555963', 0.77),
        part(0.1, -0.12, 0.55, 0.33, 0.03, '#2b2d33', 0.89),
        part(0.1, 0.15, 0.4, 0.015, 0.13, '#d1d5db', 0.75),
      ]
    case 'lampe':
      return [
        part(0, 0, 0.18, 0.03, 0.18, '#555963'),
        part(0, 0, 0.03, 0.27, 0.03, '#555963', 0.03),
        part(0, 0, 0.26, 0.2, 0.26, '#fde68a', 0.3),
      ]
    case 'plante':
      return [
        part(0, 0, 0.3, 0.25, 0.3, '#b4532a'),
        part(0, 0, 0.38, 0.25, 0.38, '#2f9e4f', 0.25),
        part(0, 0, 0.3, 0.2, 0.3, '#22863f', 0.45),
        part(0, 0, 0.18, 0.15, 0.18, '#3fb862', 0.65),
      ]
    case 'commode':
    case 'meuble-tv':
      return [
        part(0, 0, spec.w - 0.04, spec.h - 0.05, spec.d - 0.02),
        part(0, 0, spec.w, 0.05, spec.d, '#e6d5b8', spec.h - 0.05),
        part(0, spec.d / 2 - 0.005, spec.w - 0.1, spec.h - 0.15, 0.012, '#c9b08a', 0.05),
      ]
    default:
      return [part(0, 0, spec.w, spec.h, spec.d)]
  }
}

export function addObject(model: PlanModel, type: ObjectType, p: Point, rotation: Rotation = 0): PlanModel {
  const obj: ModelObject = { id: model.nextId, type, x: p.x, y: p.y, rotation }
  return { ...model, nextId: model.nextId + 1, objects: [...model.objects, obj] }
}

/** Ramène un angle en degrés entre 0 (inclus) et 360 (exclu). */
function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360
}

export function rotateObject(model: PlanModel, objectId: number): PlanModel {
  return {
    ...model,
    objects: model.objects.map((o) =>
      o.id === objectId ? { ...o, rotation: normalizeAngle(o.rotation + 90) } : o,
    ),
  }
}

export function moveObject(model: PlanModel, objectId: number, p: Point, rotation?: Rotation): PlanModel {
  if (!model.objects.some((o) => o.id === objectId)) return model
  return { ...model, objects: model.objects.map((o) => (o.id === objectId ? { ...o, x: p.x, y: p.y, rotation: rotation ?? o.rotation } : o)) }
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

const SIZE_MIN = 0.2
const SIZE_MAX = 8

/** Modifie la position, l'angle (degrés, libre) ou la taille (mètres, chaque valeur bornée entre 0,2 et 8 m) d'un objet. */
export function updateObject(
  model: PlanModel,
  objectId: number,
  patch: Partial<Pick<ModelObject, 'x' | 'y' | 'rotation' | 'size'>>,
): PlanModel {
  if (!model.objects.some((o) => o.id === objectId)) return model
  const clamp = (v: number | undefined) => (v === undefined ? undefined : Math.min(SIZE_MAX, Math.max(SIZE_MIN, v)))
  return {
    ...model,
    objects: model.objects.map((o) => {
      if (o.id !== objectId) return o
      const next: ModelObject = { ...o }
      if (patch.x !== undefined) next.x = patch.x
      if (patch.y !== undefined) next.y = patch.y
      if (patch.rotation !== undefined) next.rotation = normalizeAngle(patch.rotation)
      if (patch.size) {
        const merged = { ...o.size, ...patch.size }
        const size: NonNullable<ModelObject['size']> = {}
        if (merged.w !== undefined) size.w = clamp(merged.w)
        if (merged.d !== undefined) size.d = clamp(merged.d)
        if (merged.h !== undefined) size.h = clamp(merged.h)
        next.size = size
      }
      return next
    }),
  }
}

/** Trous à percer dans le sol d'une pièce : les trémies entièrement dedans, en coins (mètres, repère du plan). */
export function floorHoles(room: Room, model: PlanModel, plan: PlanSize): { x: number; z: number }[][] {
  const polygon = room.points.map((p) => {
    const w = toWorld(p, plan, model.widthMeters)
    return { x: w.x, y: w.z }
  })
  const holes: { x: number; z: number }[][] = []
  for (const obj of model.objects) {
    if (obj.type !== 'tremie') continue
    const { w, d } = effectiveSize(obj)
    const c = toWorld(obj, plan, model.widthMeters)
    const rotY = (-obj.rotation * Math.PI) / 180
    const cos = Math.cos(rotY)
    const sin = Math.sin(rotY)
    const corners = [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ].map(([lx, lz]) => ({ x: c.x + lx * cos + lz * sin, z: c.z - lx * sin + lz * cos }))
    if (corners.every((p) => pointInPolygon({ x: p.x, y: p.z }, polygon))) holes.push(corners)
  }
  return holes
}
