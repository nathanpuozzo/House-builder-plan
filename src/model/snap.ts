import { isStackable, isSupport, OBJECT_SPECS } from './objects'
import { metersPerPixel, toWorld } from './scene3d'
import { WALL_THICKNESS_METERS, type ModelObject, type ObjectType, type PlanModel, type PlanSize, type Point, type Wall } from './types'

/** Demi-largeur et demi-profondeur (mètres) de l'empreinte d'un objet sur le sol, selon sa rotation (degrés). */
export function objectHalfExtents(type: ObjectType, rotation: number): { hx: number; hz: number } {
  const spec = OBJECT_SPECS[type]
  const a = (rotation * Math.PI) / 180
  const c = Math.abs(Math.cos(a))
  const s = Math.abs(Math.sin(a))
  return { hx: (c * spec.w + s * spec.d) / 2, hz: (s * spec.w + c * spec.d) / 2 }
}

export interface SnapArgs {
  type: ObjectType
  rotation: number
  p: Point
  walls: Wall[]
  objects: ModelObject[]
  /** Objet en cours de déplacement : il ne s'aimante pas à lui-même. */
  ignoreId?: number
  plan: PlanSize
  model: PlanModel
  /** Rayon d'aimantation en pixels de l'image du plan. */
  radiusPx: number
}

const AXIS_TOLERANCE = 0.01 // un mur est « droit » s'il dévie de moins de 1 % de sa longueur
const NEAR_METERS = 0.5 // distance maximale entre deux empreintes pour qu'elles s'aimantent

/** Les intervalles [aLo,aHi] et [bLo,bHi] se touchent-ils (à `tol` mètres près) ? */
function overlaps(aLo: number, aHi: number, bLo: number, bHi: number, tol: number): boolean {
  return aLo < bHi + tol && bLo < aHi + tol
}

/**
 * Cale un objet contre les murs/cloisons droits et les autres objets : face contre face, arêtes ou centres alignés.
 * Chaque axe prend le candidat le plus proche dans le rayon ; sinon la position reste telle quelle.
 */
export function snapObject(args: SnapArgs): Point {
  const { type, rotation, p, walls, objects, ignoreId, plan, model, radiusPx } = args
  const radius = radiusPx * metersPerPixel(plan, model.widthMeters)
  const { hx, hz } = objectHalfExtents(type, rotation)
  const here = toWorld(p, plan, model.widthMeters)
  const xs: number[] = []
  const zs: number[] = []

  for (const wall of walls) {
    const a = toWorld({ x: wall.x1, y: wall.y1 }, plan, model.widthMeters)
    const b = toWorld({ x: wall.x2, y: wall.y2 }, plan, model.widthMeters)
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    if (length === 0) continue
    const half = WALL_THICKNESS_METERS[wall.kind] / 2
    if (Math.abs(b.x - a.x) < AXIS_TOLERANCE * length) {
      // mur vertical sur le plan : on cale l'objet à gauche ou à droite
      if (!overlaps(here.z - hz, here.z + hz, Math.min(a.z, b.z) - half, Math.max(a.z, b.z) + half, 0)) continue
      const x = (a.x + b.x) / 2
      xs.push(x - half - hx, x + half + hx)
    } else if (Math.abs(b.z - a.z) < AXIS_TOLERANCE * length) {
      if (!overlaps(here.x - hx, here.x + hx, Math.min(a.x, b.x) - half, Math.max(a.x, b.x) + half, 0)) continue
      const z = (a.z + b.z) / 2
      zs.push(z - half - hz, z + half + hz)
    }
  }

  for (const other of objects) {
    if (other.id === ignoreId) continue
    if (isStackable(type) && isSupport(other.type)) continue
    const o = toWorld(other, plan, model.widthMeters)
    const ext = objectHalfExtents(other.type, other.rotation)
    const nearZ = overlaps(here.z - hz, here.z + hz, o.z - ext.hz, o.z + ext.hz, NEAR_METERS)
    const nearX = overlaps(here.x - hx, here.x + hx, o.x - ext.hx, o.x + ext.hx, NEAR_METERS)
    if (nearZ) xs.push(o.x + ext.hx + hx, o.x - ext.hx - hx, o.x + ext.hx - hx, o.x - ext.hx + hx, o.x)
    if (nearX) zs.push(o.z + ext.hz + hz, o.z - ext.hz - hz, o.z + ext.hz - hz, o.z - ext.hz + hz, o.z)
  }

  const nearest = (candidates: number[], current: number) => {
    let best = current
    let bestDistance = radius
    for (const c of candidates) {
      const d = Math.abs(c - current)
      if (d <= bestDistance) {
        best = c
        bestDistance = d
      }
    }
    return best
  }

  const clamp = (v: number) => Math.min(100, Math.max(0, v))
  const heightMeters = plan.height * metersPerPixel(plan, model.widthMeters)
  const x = nearest(xs, here.x)
  const z = nearest(zs, here.z)
  return {
    x: x === here.x ? p.x : clamp((x / model.widthMeters) * 100),
    y: z === here.z ? p.y : clamp((z / heightMeters) * 100),
  }
}
