import { WALL_THICKNESS_METERS, type Point, type PlanModel, type PlanSize, type RoomType, type Wall } from './types'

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

/** Palette du rendu stylisé (intérieur clair, ombres douces). */
export const STYLE = { background: '#f4ecdc', wall: '#f7f0e3', partition: '#efe6d4' }
const WALL_COLOR = STYLE.wall
const PARTITION_COLOR = STYLE.partition

const TILE_FLOOR = '#e8e4da'
const WOOD_FLOOR = '#d9a566'

/** Couleur du sol d'une pièce : carrelage clair (cuisine, eau) ou parquet chaud. */
export function floorColor(type: RoomType): string {
  return type === 'cuisine' || type === 'salle-de-bain' || type === 'wc' ? TILE_FLOOR : WOOD_FLOOR
}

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

/** Netteté de la 3D : au plus 2 sur GSM (pour rester fluide), jusqu'à 3 sur PC, jamais moins de 1. */
export function pixelRatioFor(devicePixelRatio: number, isDesktop: boolean): number {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1
  return Math.max(1, Math.min(dpr, isDesktop ? 3 : 2))
}

/** L'écran est-il celui d'un PC (large, avec une souris) ? Même condition que la mise en page PC du CSS. */
export function isDesktopScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 900px) and (pointer: fine)').matches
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
  offsetY = 0,
  shift = { x: 0, z: 0 },
): { x: number; y: number; z: number } {
  const w = toWorld(task, plan, model.widthMeters)
  return { x: w.x + shift.x, y: offsetY + model.wallHeightMeters + 0.3, z: w.z + shift.z }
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

/** Hauteur (m) d'un mur de devant abaissé : on voit toujours son épaisseur, mais plus rien derrière. */
export const LOWERED_WALL_HEIGHT = 0.15

/**
 * 1 si le mur reste entier, sinon le rapport de hauteur d'un mur « de devant » abaissé : mur du côté de la caméra
 * (au-delà du quart de la profondeur de la maison) dont la face regarde la caméra (à moins de 60°).
 */
export function frontWallScale(wall: Wall, plan: PlanSize, model: PlanModel, yaw: number): number {
  if (model.walls.length === 0) return 1
  const toward = { x: Math.sin(yaw), z: Math.cos(yaw) } // direction horizontale vers la caméra
  const points = model.walls.flatMap((w) => [
    toWorld({ x: w.x1, y: w.y1 }, plan, model.widthMeters),
    toWorld({ x: w.x2, y: w.y2 }, plan, model.widthMeters),
  ])
  const mid = {
    x: (Math.min(...points.map((p) => p.x)) + Math.max(...points.map((p) => p.x))) / 2,
    z: (Math.min(...points.map((p) => p.z)) + Math.max(...points.map((p) => p.z))) / 2,
  }
  const depth = Math.max(...points.map((p) => Math.abs((p.x - mid.x) * toward.x + (p.z - mid.z) * toward.z)))
  const a = toWorld({ x: wall.x1, y: wall.y1 }, plan, model.widthMeters)
  const b = toWorld({ x: wall.x2, y: wall.y2 }, plan, model.widthMeters)
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  if (length === 0) return 1
  const along = ((a.x + b.x) / 2 - mid.x) * toward.x + ((a.z + b.z) / 2 - mid.z) * toward.z
  const facing = Math.abs(((b.z - a.z) / length) * -toward.x + ((b.x - a.x) / length) * toward.z)
  return along > 0.25 * depth && facing > 0.5 ? LOWERED_WALL_HEIGHT / model.wallHeightMeters : 1
}
