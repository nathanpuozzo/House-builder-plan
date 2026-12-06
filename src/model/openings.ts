import { distanceToSegment, toPixels } from './geometry'
import { toWorld, wallBox, type Box } from './scene3d'
import { WALL_THICKNESS_METERS, type Opening, type OpeningKind, type PlanModel, type PlanSize, type Point, type Wall } from './types'

/** Dimensions (mètres) : largeur, hauteur de l'allège (sol → bas de l'ouverture) et hauteur de l'ouverture. */
export const OPENING_SPECS: Record<OpeningKind, { label: string; width: number; sill: number; height: number }> = {
  porte: { label: 'Porte', width: 0.9, sill: 0, height: 2.05 },
  fenetre: { label: 'Fenêtre', width: 1.2, sill: 0.9, height: 1.1 },
  baie: { label: 'Baie vitrée', width: 2.4, sill: 0, height: 2.1 },
}

export function addOpening(model: PlanModel, wallId: number, t: number, kind: OpeningKind): PlanModel {
  const opening: Opening = {
    id: model.nextId,
    wallId,
    t: Math.min(1, Math.max(0, t)),
    width: OPENING_SPECS[kind].width,
    kind,
  }
  return { ...model, nextId: model.nextId + 1, openings: [...(model.openings ?? []), opening] }
}

/** Change la largeur d'une ouverture (bornée entre 0,4 et 6 m). */
export function setOpeningWidth(model: PlanModel, openingId: number, width: number): PlanModel {
  const w = Math.min(6, Math.max(0.4, width))
  return { ...model, openings: (model.openings ?? []).map((o) => (o.id === openingId ? { ...o, width: w } : o)) }
}

export function removeOpening(model: PlanModel, openingId: number): PlanModel {
  return { ...model, openings: (model.openings ?? []).filter((o) => o.id !== openingId) }
}

/** Mur le plus proche du point touché (à moins de `radiusPx` pixels) et position le long du mur (0–1). */
export function openingAt(
  p: Point,
  model: PlanModel,
  plan: PlanSize,
  radiusPx: number,
): { wallId: number; t: number } | undefined {
  const px = toPixels(p, plan)
  let best: { wallId: number; t: number } | undefined
  let bestDistance = radiusPx
  for (const wall of model.walls) {
    const a = toPixels({ x: wall.x1, y: wall.y1 }, plan)
    const b = toPixels({ x: wall.x2, y: wall.y2 }, plan)
    const d = distanceToSegment(px, a, b)
    if (d > bestDistance) continue
    const lengthSquared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    if (lengthSquared === 0) continue
    const t = ((px.x - a.x) * (b.x - a.x) + (px.y - a.y) * (b.y - a.y)) / lengthSquared
    best = { wallId: wall.id, t: Math.min(1, Math.max(0, t)) }
    bestDistance = d
  }
  return best
}

/** Ouverture déjà posée la plus proche du point touché (centre à moins de `radiusPx` pixels). */
export function openingHit(p: Point, model: PlanModel, plan: PlanSize, radiusPx: number): Opening | undefined {
  const px = toPixels(p, plan)
  let best: Opening | undefined
  let bestDistance = radiusPx
  for (const o of model.openings ?? []) {
    const wall = model.walls.find((w) => w.id === o.wallId)
    if (!wall) continue
    const c = toPixels({ x: wall.x1 + o.t * (wall.x2 - wall.x1), y: wall.y1 + o.t * (wall.y2 - wall.y1) }, plan)
    const d = Math.hypot(px.x - c.x, px.y - c.y)
    if (d <= bestDistance) {
      best = o
      bestDistance = d
    }
  }
  return best
}

/** Trait (en % de l'image) que l'ouverture occupe sur son mur, pour le dessin du plan. */
export function openingSegment(
  o: Opening,
  wall: Wall,
  plan: PlanSize,
  model: PlanModel,
): { x1: number; y1: number; x2: number; y2: number } {
  const a = toWorld({ x: wall.x1, y: wall.y1 }, plan, model.widthMeters)
  const b = toWorld({ x: wall.x2, y: wall.y2 }, plan, model.widthMeters)
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
  const width = Math.min(o.width, length)
  const half = width / 2 / length // moitié de la largeur, en fraction du mur
  const center = Math.min(1 - half, Math.max(half, o.t))
  const at = (t: number) => ({ x: wall.x1 + t * (wall.x2 - wall.x1), y: wall.y1 + t * (wall.y2 - wall.y1) })
  const from = at(center - half)
  const to = at(center + half)
  return { x1: from.x, y1: from.y, x2: to.x, y2: to.y }
}

/**
 * Pièces du mur : pans pleins entre les ouvertures, avec un linteau au-dessus de chaque ouverture
 * et une allège en dessous (fenêtres). Sans ouverture : le mur plein, identique à `wallBox`.
 */
export function wallPieces(wall: Wall, openings: Opening[], plan: PlanSize, model: PlanModel): Box[] {
  const full = wallBox(wall, plan, model)
  const mine = openings.filter((o) => o.wallId === wall.id)
  if (mine.length === 0) return [full]

  const a = toWorld({ x: wall.x1, y: wall.y1 }, plan, model.widthMeters)
  const b = toWorld({ x: wall.x2, y: wall.y2 }, plan, model.widthMeters)
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const dir = { x: (b.x - a.x) / length, z: (b.z - a.z) / length }
  const thickness = WALL_THICKNESS_METERS[wall.kind]
  const height = model.wallHeightMeters

  /** Boîte entre les abscisses s0 et s1 le long du mur, de la hauteur y0 à y1. */
  const piece = (s0: number, s1: number, y0: number, y1: number): Box => ({
    ...full,
    cx: a.x + dir.x * ((s0 + s1) / 2),
    cy: (y0 + y1) / 2,
    cz: a.z + dir.z * ((s0 + s1) / 2),
    sx: s1 - s0,
    sy: y1 - y0,
  })

  const spans = mine
    .map((o) => {
      const spec = OPENING_SPECS[o.kind]
      const width = Math.min(o.width, length)
      const center = Math.min(length - width / 2, Math.max(width / 2, o.t * length))
      const top = Math.min(height, spec.sill + spec.height)
      return { from: center - width / 2, to: center + width / 2, sill: spec.sill, top }
    })
    .sort((p, q) => p.from - q.from)

  const pieces: Box[] = []
  let cursor = -thickness / 2 // le mur plein dépasse de l'épaisseur aux deux bouts, pour fermer les angles
  for (const span of spans) {
    if (span.from < cursor) continue // ouvertures qui se chevauchent : la suivante est ignorée
    if (span.from - cursor > 1e-6) pieces.push(piece(cursor, span.from, 0, height))
    if (span.sill > 0) pieces.push(piece(span.from, span.to, 0, span.sill))
    if (height - span.top > 1e-6) pieces.push(piece(span.from, span.to, span.top, height))
    cursor = span.to
  }
  const end = length + thickness / 2
  if (end - cursor > 1e-6) pieces.push(piece(cursor, end, 0, height))
  return pieces
}
