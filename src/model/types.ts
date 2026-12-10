/** Point en % de l'image du plan (x : % de la largeur, y : % de la hauteur) — comme les épingles de tâches. */
export interface Point {
  x: number
  y: number
}

/** Taille de l'image du plan stockée, en pixels. */
export interface PlanSize {
  width: number
  height: number
}

export type WallKind = 'mur' | 'cloison'

export interface Wall {
  id: number
  x1: number
  y1: number
  x2: number
  y2: number
  kind: WallKind
}

export type RoomType =
  | 'cuisine'
  | 'salon'
  | 'salle-a-manger'
  | 'chambre'
  | 'salle-de-bain'
  | 'wc'
  | 'couloir'
  | 'autre'

export interface Room {
  id: number
  name: string
  type: RoomType
  points: Point[]
  /** Couleur choisie (absente : couleur selon le type) */
  color?: string
}

export type ObjectType =
  | 'escalier'
  | 'tremie'
  | 'rambarde'
  | 'cuisine'
  | 'plan-travail'
  | 'evier'
  | 'taque'
  | 'colonne'
  | 'frigo'
  | 'canape'
  | 'tv'
  | 'table'
  | 'lit'
  | 'baignoire'
  | 'douche'
  | 'wc'
  | 'meuble-tv'
  | 'commode'
  | 'table-basse'
  | 'bureau'
  | 'etagere'
  | 'lampe'
  | 'plante'

export type OpeningKind = 'porte' | 'fenetre' | 'baie'

/** Porte ou fenêtre percée dans un mur : `t` (0–1) est la position du centre le long du mur. */
export interface Opening {
  id: number
  wallId: number
  t: number
  /** Largeur en mètres */
  width: number
  kind: OpeningKind
}

/** Angle en degrés (0–360) ; les anciennes valeurs 0, 90, 180 et 270 restent valides. */
export type Rotation = number

export interface ModelObject {
  id: number
  type: ObjectType
  x: number
  y: number
  rotation: Rotation
  /** Taille réglée (mètres) ; les valeurs absentes gardent celles du modèle d'objet. */
  size?: { w?: number; d?: number; h?: number }
}

/** Maquette d'un plan : murs, pièces et objets, enregistrée dans le champ `model` du plan. */
export interface PlanModel {
  /** Largeur approximative du plan en mètres (sert seulement à donner des hauteurs crédibles) */
  widthMeters: number
  wallHeightMeters: number
  /** Prochain identifiant libre (murs, pièces et objets partagent le compteur) */
  nextId: number
  walls: Wall[]
  rooms: Room[]
  objects: ModelObject[]
  /** Portes et fenêtres (absent des anciennes maquettes) */
  openings?: Opening[]
}

export const DEFAULT_WIDTH_METERS = 12
export const DEFAULT_WALL_HEIGHT_METERS = 2.5

export const WALL_THICKNESS_METERS: Record<WallKind, number> = {
  mur: 0.2,
  cloison: 0.1,
}

export function emptyModel(): PlanModel {
  return {
    widthMeters: DEFAULT_WIDTH_METERS,
    wallHeightMeters: DEFAULT_WALL_HEIGHT_METERS,
    nextId: 1,
    walls: [],
    rooms: [],
    objects: [],
  }
}
