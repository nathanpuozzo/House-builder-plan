import { distanceToSegment, toPixels } from './geometry'
import type { PlanModel, PlanSize, Point, Room, RoomType, Wall } from './types'

export const ROOM_PRESETS: { type: RoomType; label: string; color: string }[] = [
  { type: 'cuisine', label: 'Cuisine', color: '#f59e0b' },
  { type: 'salon', label: 'Salon', color: '#10b981' },
  { type: 'salle-a-manger', label: 'Salle à manger', color: '#ef4444' },
  { type: 'chambre', label: 'Chambre', color: '#8b5cf6' },
  { type: 'salle-de-bain', label: 'Salle de bain', color: '#06b6d4' },
  { type: 'wc', label: 'WC', color: '#64748b' },
  { type: 'couloir', label: 'Couloir', color: '#a8a29e' },
]

/** Couleurs proposées pour une pièce : huit vives, puis le parquet et le carrelage. */
export const ROOM_COLORS = ['#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4', '#3b82f6', '#ec4899', '#84cc16', '#d9a566', '#e8e4da']

/** Couleur d'une pièce sur le plan : celle choisie, sinon celle du type ; les noms personnalisés reçoivent une couleur vive. */
export function roomColor(room: Room): string {
  return room.color ?? ROOM_PRESETS.find((p) => p.type === room.type)?.color ?? ROOM_COLORS[room.id % 8]
}

/** Choisit la couleur d'une pièce, ou revient à la couleur d'origine avec `undefined`. */
export function setRoomColor(model: PlanModel, roomId: number, color: string | undefined): PlanModel {
  const rooms = model.rooms.map((room) => {
    if (room.id !== roomId) return room
    const next = { ...room }
    if (color) next.color = color
    else delete next.color
    return next
  })
  return { ...model, rooms }
}

/** Opacité des éléments qui n'appartiennent pas à la pièce choisie. */
export const DIMMED_OPACITY = 0.25

/** Lancer de rayon : un point est dedans s'il croise un nombre impair de côtés. */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function roomOfPoint(p: Point, rooms: Room[]): Room | undefined {
  return rooms.find((r) => pointInPolygon(p, r.points))
}

/** Le milieu du mur est-il à moins de `tolerancePx` (pixels de l'image) d'un côté de la pièce ? */
export function wallTouchesRoom(wall: Wall, room: Room, plan: PlanSize, tolerancePx = 12): boolean {
  const mid = toPixels({ x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2 }, plan)
  const pts = room.points.map((p) => toPixels(p, plan))
  return pts.some((a, i) => distanceToSegment(mid, a, pts[(i + 1) % pts.length]) <= tolerancePx)
}

/** Opacité d'un élément : 1 si rien n'est choisi ou s'il est dans la pièce choisie, sinon estompé. */
export function itemOpacity(selected: Room | undefined, inSelected: boolean): number {
  return !selected || inSelected ? 1 : DIMMED_OPACITY
}

/** Ajoute une pièce. Retourne le même objet `model` s'il y a moins de 3 points. */
export function addRoom(model: PlanModel, points: Point[], name: string, type: RoomType): PlanModel {
  if (points.length < 3) return model
  const room: Room = { id: model.nextId, name, type, points: points.map((p) => ({ ...p })) }
  return { ...model, nextId: model.nextId + 1, rooms: [...model.rooms, room] }
}

export function removeRoom(model: PlanModel, roomId: number): PlanModel {
  return { ...model, rooms: model.rooms.filter((r) => r.id !== roomId) }
}

/** Deux coins à moins de cette distance (pixels de l'image) sont le même : les pièces voisines le partagent. */
const SAME_CORNER_PX = 4

const pxDistance = (a: Point, b: Point, plan: PlanSize) => {
  const p = toPixels(a, plan)
  const q = toPixels(b, plan)
  return Math.hypot(p.x - q.x, p.y - q.y)
}

/** Coin de pièce le plus proche du point, s'il est à moins de `radiusPx` pixels de l'image. */
export function roomCornerAt(p: Point, rooms: Room[], plan: PlanSize, radiusPx: number): Point | undefined {
  let best: Point | undefined
  let bestDistance = radiusPx
  for (const room of rooms) {
    for (const corner of room.points) {
      const d = pxDistance(p, corner, plan)
      if (d <= bestDistance) {
        bestDistance = d
        best = corner
      }
    }
  }
  return best && { ...best }
}

/** Déplace un coin dans toutes les pièces qui le partagent. Retourne le même `model` s'il n'y a pas de coin là. */
export function moveRoomCorner(model: PlanModel, from: Point, to: Point, plan: PlanSize): PlanModel {
  let moved = false
  const rooms = model.rooms.map((room) => ({
    ...room,
    points: room.points.map((corner) => {
      if (pxDistance(corner, from, plan) > SAME_CORNER_PX) return corner
      moved = true
      return { ...to }
    }),
  }))
  return moved ? { ...model, rooms } : model
}
