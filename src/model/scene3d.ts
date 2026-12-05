import { WALL_THICKNESS_METERS, type Point, type PlanModel, type PlanSize, type Wall } from './types'

/** Boîte 3D (mètres, Y vers le haut) : centre, dimensions, rotation autour de l'axe vertical. */
export interface Box {
  cx: number
  cy: number
  cz: number
  sx: number
  sy: number
  sz: number
  rotY: number
  color: string
}

/** Angle de la caméra au-dessus de l'horizon : celui d'une vue isométrique classique (≈ 35,26°). */
export const ISO_ELEVATION = Math.atan(1 / Math.SQRT2)
export const ZOOM3D_MIN = 0.7
export const ZOOM3D_MAX = 2

const WALL_COLOR = '#e7e5e4'
const PARTITION_COLOR = '#d6d3d1'

/** Mètres représentés par un pixel de l'image du plan (l'image fait `widthMeters` de large). */
export function metersPerPixel(plan: PlanSize, widthMeters: number): number {
  return widthMeters / plan.width
}

/** Point du plan (en %) → position au sol en mètres (x vers la droite, z vers le bas du plan). */
export function toWorld(p: Point, plan: PlanSize, widthMeters: number): { x: number; z: number } {
  const m = metersPerPixel(plan, widthMeters)
  return { x: (p.x / 100) * plan.width * m, z: (p.y / 100) * plan.height * m }
}

/** Mur → boîte. La longueur est augmentée de l'épaisseur pour que les angles se ferment sans trou. */
export function wallBox(wall: Wall, plan: PlanSize, model: PlanModel): Box {
  const a = toWorld({ x: wall.x1, y: wall.y1 }, plan, model.widthMeters)
  const b = toWorld({ x: wall.x2, y: wall.y2 }, plan, model.widthMeters)
  const dx = b.x - a.x
  const dz = b.z - a.z
  const thickness = WALL_THICKNESS_METERS[wall.kind]
  return {
    cx: (a.x + b.x) / 2,
    cy: model.wallHeightMeters / 2,
    cz: (a.z + b.z) / 2,
    sx: Math.hypot(dx, dz) + thickness,
    sy: model.wallHeightMeters,
    sz: thickness,
    rotY: -Math.atan2(dz, dx),
    color: wall.kind === 'mur' ? WALL_COLOR : PARTITION_COLOR,
  }
}

export function wallBoxes(plan: PlanSize, model: PlanModel): Box[] {
  return model.walls.map((w) => wallBox(w, plan, model))
}

/** Position de la caméra par rapport à son point visé, à `distance`, tournée de `yaw` autour de l'axe vertical. */
export function cameraOffset(yaw: number, distance: number): { x: number; y: number; z: number } {
  return {
    x: distance * Math.cos(ISO_ELEVATION) * Math.sin(yaw),
    y: distance * Math.sin(ISO_ELEVATION),
    z: distance * Math.cos(ISO_ELEVATION) * Math.cos(yaw),
  }
}

/**
 * Déplace le point visé quand on glisse deux doigts de (dxPx, dyPx) : le contenu suit le doigt.
 * Un glissé vertical est divisé par sin(élévation) car le sol est vu en perspective écrasée.
 */
export function panTarget(
  target: { x: number; z: number },
  dxPx: number,
  dyPx: number,
  yaw: number,
  metersPerScreenPx: number,
): { x: number; z: number } {
  const right = { x: Math.cos(yaw), z: -Math.sin(yaw) }
  const forward = { x: -Math.sin(yaw), z: -Math.cos(yaw) }
  const side = dxPx * metersPerScreenPx
  const depth = (dyPx * metersPerScreenPx) / Math.sin(ISO_ELEVATION)
  return {
    x: target.x - right.x * side + forward.x * depth,
    z: target.z - right.z * side + forward.z * depth,
  }
}

export function clampZoom3d(z: number): number {
  return Math.min(ZOOM3D_MAX, Math.max(ZOOM3D_MIN, z))
}

/** Le téléphone sait-il afficher de la 3D (WebGL) ? */
export function hasWebGL(
  createCanvas: () => { getContext(id: string): unknown } = () => document.createElement('canvas'),
): boolean {
  try {
    const canvas = createCanvas()
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/** Position 3D d'une épingle de tâche : au même endroit que sur le plan, un peu au-dessus des murs. */
export function pinPosition(
  task: { x: number; y: number },
  plan: PlanSize,
  model: PlanModel,
): { x: number; y: number; z: number } {
  const w = toWorld(task, plan, model.widthMeters)
  return { x: w.x, y: model.wallHeightMeters + 0.3, z: w.z }
}

/** Index du point le plus proche de (tx, ty) à moins de `radiusPx`, sinon -1. */
export function nearestPoint(points: Point[], tx: number, ty: number, radiusPx: number): number {
  let best = -1
  let bestDistance = radiusPx
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - tx, p.y - ty)
    if (d <= bestDistance) {
      best = i
      bestDistance = d
    }
  })
  return best
}
