import { OBJECT_SPECS } from './objects'
import { OPENING_SPECS } from './openings'
import {
  DEFAULT_WALL_HEIGHT_METERS,
  DEFAULT_WIDTH_METERS,
  type ModelObject,
  type ObjectType,
  type Opening,
  type OpeningKind,
  type PlanModel,
  type Room,
  type RoomType,
  type Wall,
  type WallKind,
} from './types'

const ROOM_TYPES: RoomType[] = ['cuisine', 'salon', 'salle-a-manger', 'chambre', 'salle-de-bain', 'wc', 'couloir', 'autre']
const WALL_KINDS: WallKind[] = ['mur', 'cloison']
const OBJECT_TYPES = Object.keys(OBJECT_SPECS) as ObjectType[]
const OPENING_KINDS = Object.keys(OPENING_SPECS) as OpeningKind[]

/** Réponse attendue de l'IA, telle que décrite par `AI_SCHEMA`. */
export interface AiResponse {
  widthMeters: number
  walls: { x1: number; y1: number; x2: number; y2: number; kind: string }[]
  rooms: { name: string; type: string; points: { x: number; y: number }[] }[]
  /** `wall` est l'indice du mur dans la liste `walls`. */
  openings: { wall: number; t: number; width: number; kind: string }[]
  objects: { type: string; x: number; y: number; rotation: number; w: number; d: number }[]
}

const pct = { type: 'number', description: 'Pourcentage de l’image, de 0 à 100' }

/** Schéma JSON de la réponse (sortie structurée). */
export const AI_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['widthMeters', 'walls', 'rooms', 'openings', 'objects'],
  properties: {
    widthMeters: { type: 'number', description: 'Largeur réelle de toute l’image, en mètres' },
    walls: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['x1', 'y1', 'x2', 'y2', 'kind'],
        properties: { x1: pct, y1: pct, x2: pct, y2: pct, kind: { type: 'string', enum: WALL_KINDS } },
      },
    },
    rooms: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'type', 'points'],
        properties: {
          name: { type: 'string' },
          type: { type: 'string', enum: ROOM_TYPES },
          points: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['x', 'y'], properties: { x: pct, y: pct } },
          },
        },
      },
    },
    openings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['wall', 't', 'width', 'kind'],
        properties: {
          wall: { type: 'integer', description: 'Indice (à partir de 0) du mur dans la liste walls' },
          t: { type: 'number', description: 'Position du centre le long du mur, de 0 à 1' },
          width: { type: 'number', description: 'Largeur en mètres' },
          kind: { type: 'string', enum: OPENING_KINDS },
        },
      },
    },
    objects: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'x', 'y', 'rotation', 'w', 'd'],
        properties: {
          type: { type: 'string', enum: OBJECT_TYPES },
          x: pct,
          y: pct,
          rotation: { type: 'number', description: 'Angle en degrés' },
          w: { type: 'number', description: 'Largeur en mètres' },
          d: { type: 'number', description: 'Profondeur en mètres' },
        },
      },
    },
  },
} as const

export const AI_PROMPT = `Tu reçois l’image d’un plan de maison vu de dessus. Reconstitue-le sous forme de maquette.

Règles :
- Toutes les coordonnées sont en pourcentage (%) de l’image, de 0 à 100 : x vers la droite, y vers le bas.
- Murs : un segment par mur, avec kind « mur » (porteur, extérieur) ou « cloison » (intérieure, fine).
- Pièces : le contour en points (au moins 3), un nom lisible et un type parmi la liste fermée.
- Portes, fenêtres et baies : l’indice du mur concerné, la position (t de 0 à 1 le long du mur) et la largeur en mètres.
- Objets : uniquement les meubles et équipements réellement dessinés, avec un type de la liste fermée.
- Lis les cotes écrites sur le plan pour estimer widthMeters, la largeur réelle de toute l’image en mètres.
- Ne mets que ce qui est visible : n’invente rien. Dans le doute, omets.`

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const pc = (v: unknown) => clamp(num(v, 0), 0, 100)

const MERGE_PCT = 1
const MIN_WALL_PCT = 0.5

/** Convertit la réponse de l'IA en maquette sûre (bornes, fusions, éléments invalides retirés). */
export function modelFromAi(r: AiResponse, opts: { widthMeters?: number }): PlanModel {
  let nextId = 1

  // murs : on garde l'indice d'origine pour relier les ouvertures
  const wallIdByIndex = new Map<number, number>()
  const walls: Wall[] = []
  ;(r.walls ?? []).forEach((w, index) => {
    const x1 = pc(w.x1)
    const y1 = pc(w.y1)
    const x2 = pc(w.x2)
    const y2 = pc(w.y2)
    if (Math.hypot(x2 - x1, y2 - y1) < MIN_WALL_PCT) return
    const kind: WallKind = WALL_KINDS.includes(w.kind as WallKind) ? (w.kind as WallKind) : 'mur'
    const wall: Wall = { id: nextId++, x1, y1, x2, y2, kind }
    wallIdByIndex.set(index, wall.id)
    walls.push(wall)
  })

  // extrémités proches : on les ramène sur la première rencontrée pour fermer les angles
  const anchors: { x: number; y: number }[] = []
  const snap = (x: number, y: number) => {
    const found = anchors.find((a) => Math.hypot(a.x - x, a.y - y) < MERGE_PCT)
    if (found) return found
    const a = { x, y }
    anchors.push(a)
    return a
  }
  for (const w of walls) {
    const a = snap(w.x1, w.y1)
    const b = snap(w.x2, w.y2)
    w.x1 = a.x
    w.y1 = a.y
    w.x2 = b.x
    w.y2 = b.y
  }

  const rooms: Room[] = []
  for (const room of r.rooms ?? []) {
    const points = (room.points ?? []).map((p) => ({ x: pc(p.x), y: pc(p.y) }))
    if (points.length < 3) continue
    const type: RoomType = ROOM_TYPES.includes(room.type as RoomType) ? (room.type as RoomType) : 'autre'
    rooms.push({ id: nextId++, name: String(room.name ?? '').trim() || 'Pièce', type, points })
  }

  const openings: Opening[] = []
  for (const o of r.openings ?? []) {
    const wallId = wallIdByIndex.get(o.wall)
    if (wallId === undefined || !OPENING_KINDS.includes(o.kind as OpeningKind)) continue
    openings.push({
      id: nextId++,
      wallId,
      t: clamp(num(o.t, 0.5), 0, 1),
      width: clamp(num(o.width, OPENING_SPECS[o.kind as OpeningKind].width), 0.4, 5),
      kind: o.kind as OpeningKind,
    })
  }

  const objects: ModelObject[] = []
  for (const o of r.objects ?? []) {
    if (!OBJECT_TYPES.includes(o.type as ObjectType)) continue
    const rotation = ((num(o.rotation, 0) % 360) + 360) % 360
    objects.push({
      id: nextId++,
      type: o.type as ObjectType,
      x: pc(o.x),
      y: pc(o.y),
      rotation,
      size: { w: clamp(num(o.w, OBJECT_SPECS[o.type as ObjectType].w), 0.2, 8), d: clamp(num(o.d, OBJECT_SPECS[o.type as ObjectType].d), 0.2, 8) },
    })
  }

  const widthMeters = opts.widthMeters ?? clamp(num(r.widthMeters, DEFAULT_WIDTH_METERS), 4, 40)
  return { widthMeters, wallHeightMeters: DEFAULT_WALL_HEIGHT_METERS, nextId, walls, rooms, objects, openings }
}
