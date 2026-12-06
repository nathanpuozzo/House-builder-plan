import type { Point, PlanModel, PlanSize, Wall, WallKind } from './types'

/** Un mur plus court (en pixels de l'image) est considéré comme un double toucher et ignoré. */
export const MIN_WALL_PX = 4

/** Écart maximal (en degrés) à l'horizontale ou à la verticale pour s'aligner. */
const ORTHOGONAL_SNAP_DEGREES = 8

/** Deux extrémités à moins de 1 px l'une de l'autre sont la même. */
const SAME_POINT_PX = 1

/** % de l'image → pixels de l'image (les deux axes ont des échelles différentes : on mesure toujours en pixels). */
export function toPixels(p: Point, plan: PlanSize): Point {
  return { x: (p.x / 100) * plan.width, y: (p.y / 100) * plan.height }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) return distance(p, a)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared))
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy })
}

const start = (w: Wall): Point => ({ x: w.x1, y: w.y1 })
const end = (w: Wall): Point => ({ x: w.x2, y: w.y2 })

/**
 * Aimante un point touché :
 * 1. à l'extrémité de mur la plus proche si elle est à moins de `radiusPx` (pixels de l'image) ;
 * 2. sinon, avec `anchor` et `orthogonal`, à l'horizontale/verticale de l'ancre si l'écart d'angle est faible ;
 * 3. sinon, le point tel quel.
 */
export function snapPoint(
  p: Point,
  walls: Wall[],
  plan: PlanSize,
  radiusPx: number,
  anchor?: Point,
  orthogonal = true,
): Point {
  const px = toPixels(p, plan)

  let best: Point | undefined
  let bestDistance = radiusPx
  for (const wall of walls) {
    for (const endpoint of [start(wall), end(wall)]) {
      const d = distance(px, toPixels(endpoint, plan))
      if (d <= bestDistance) {
        bestDistance = d
        best = endpoint
      }
    }
  }
  if (best) return { ...best }

  if (anchor && orthogonal) {
    const a = toPixels(anchor, plan)
    const dx = Math.abs(px.x - a.x)
    const dy = Math.abs(px.y - a.y)
    if (dx > 0 || dy > 0) {
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI // 0° = horizontal, 90° = vertical
      if (angle < ORTHOGONAL_SNAP_DEGREES) return { x: p.x, y: anchor.y }
      if (angle > 90 - ORTHOGONAL_SNAP_DEGREES) return { x: anchor.x, y: p.y }
    }
  }
  return p
}

/** Mur le plus proche du point, s'il est à moins de `radiusPx` pixels de l'image. */
export function wallAt(p: Point, walls: Wall[], plan: PlanSize, radiusPx: number): Wall | undefined {
  const px = toPixels(p, plan)
  let best: Wall | undefined
  let bestDistance = radiusPx
  for (const wall of walls) {
    const d = distanceToSegment(px, toPixels(start(wall), plan), toPixels(end(wall), plan))
    if (d <= bestDistance) {
      bestDistance = d
      best = wall
    }
  }
  return best
}

function samePoint(a: Point, b: Point, plan: PlanSize): boolean {
  return distance(toPixels(a, plan), toPixels(b, plan)) < SAME_POINT_PX
}

/** Ajoute un mur. Retourne le même objet `model` si le mur est refusé (trop court ou déjà présent). */
export function addWall(model: PlanModel, a: Point, b: Point, kind: WallKind, plan: PlanSize): PlanModel {
  if (distance(toPixels(a, plan), toPixels(b, plan)) < MIN_WALL_PX) return model

  const duplicate = model.walls.some(
    (w) =>
      (samePoint(start(w), a, plan) && samePoint(end(w), b, plan)) ||
      (samePoint(start(w), b, plan) && samePoint(end(w), a, plan)),
  )
  if (duplicate) return model

  const wall: Wall = { id: model.nextId, x1: a.x, y1: a.y, x2: b.x, y2: b.y, kind }
  return { ...model, nextId: model.nextId + 1, walls: [...model.walls, wall] }
}

export function removeWall(model: PlanModel, wallId: number): PlanModel {
  const next = { ...model, walls: model.walls.filter((w) => w.id !== wallId) }
  // les portes et fenêtres d'un mur disparaissent avec lui
  return model.openings ? { ...next, openings: model.openings.filter((o) => o.wallId !== wallId) } : next
}
