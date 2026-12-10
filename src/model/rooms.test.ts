import { describe, expect, it } from 'vitest'
import {
  addRoom,
  moveRoomCorner,
  roomColor,
  roomCornerAt,
  ROOM_COLORS,
  setRoomColor,
  DIMMED_OPACITY,
  itemOpacity,
  pointInPolygon,
  removeRoom,
  roomOfPoint,
  wallTouchesRoom,
} from './rooms'
import { emptyModel, type Room, type Wall } from './types'

const plan = { width: 1000, height: 500 }
const square = [
  { x: 10, y: 10 },
  { x: 50, y: 10 },
  { x: 50, y: 50 },
  { x: 10, y: 50 },
]
const room: Room = { id: 1, name: 'Salon', type: 'salon', points: square }
const neighbour: Room = {
  id: 2,
  name: 'Cuisine',
  type: 'cuisine',
  points: [
    { x: 50, y: 10 },
    { x: 90, y: 10 },
    { x: 90, y: 50 },
    { x: 50, y: 50 },
  ],
}
const wall = (x1: number, y1: number, x2: number, y2: number): Wall => ({ id: 9, x1, y1, x2, y2, kind: 'mur' })

describe('pointInPolygon / roomOfPoint', () => {
  it('reconnaît un point dedans et dehors', () => {
    expect(pointInPolygon({ x: 30, y: 30 }, square)).toBe(true)
    expect(pointInPolygon({ x: 60, y: 30 }, square)).toBe(false)
  })

  it("roomOfPoint trouve la pièce, ou rien", () => {
    expect(roomOfPoint({ x: 30, y: 30 }, [room, neighbour])).toBe(room)
    expect(roomOfPoint({ x: 70, y: 30 }, [room, neighbour])).toBe(neighbour)
    expect(roomOfPoint({ x: 95, y: 95 }, [room, neighbour])).toBeUndefined()
  })
})

describe('wallTouchesRoom', () => {
  it("vrai pour un mur le long d'un côté", () => {
    expect(wallTouchesRoom(wall(10, 10, 50, 10), room, plan)).toBe(true)
  })

  it('faux pour un mur éloigné', () => {
    expect(wallTouchesRoom(wall(70, 70, 90, 70), room, plan)).toBe(false)
  })

  it('un mur commun touche les deux pièces voisines', () => {
    const shared = wall(50, 10, 50, 50)
    expect(wallTouchesRoom(shared, room, plan)).toBe(true)
    expect(wallTouchesRoom(shared, neighbour, plan)).toBe(true)
  })
})

describe('itemOpacity', () => {
  it('tout est opaque quand aucune pièce n’est choisie', () => {
    expect(itemOpacity(undefined, false)).toBe(1)
  })

  it('la pièce choisie reste opaque', () => {
    expect(itemOpacity(room, true)).toBe(1)
  })

  it('le reste est estompé, y compris ce qui n’appartient à aucune pièce', () => {
    expect(itemOpacity(room, false)).toBe(DIMMED_OPACITY)
    expect(DIMMED_OPACITY).toBe(0.25)
    const inSelected = roomOfPoint({ x: 95, y: 95 }, [room]) !== undefined
    expect(itemOpacity(room, inSelected)).toBe(0.25)
  })
})

describe('addRoom / removeRoom', () => {
  it('refuse moins de 3 points (même objet)', () => {
    const base = emptyModel()
    expect(addRoom(base, square.slice(0, 2), 'Salon', 'salon')).toBe(base)
  })

  it('ajoute une pièce avec le prochain identifiant', () => {
    const base = emptyModel()
    const next = addRoom(base, square.slice(0, 3), 'Salon', 'salon')
    expect(next.rooms).toHaveLength(1)
    expect(next.rooms[0]).toMatchObject({ id: 1, name: 'Salon', type: 'salon' })
    expect(next.nextId).toBe(2)
    expect(base.rooms).toHaveLength(0)
  })

  it('retire une pièce par son identifiant', () => {
    const one = addRoom(emptyModel(), square, 'Salon', 'salon')
    expect(removeRoom(one, 1).rooms).toHaveLength(0)
    expect(removeRoom(one, 99).rooms).toHaveLength(1)
  })
})

describe('coins des pièces', () => {
  const plan = { width: 1000, height: 1000 }
  const model = {
    ...emptyModel(),
    walls: [{ id: 3, x1: 10, y1: 10, x2: 50, y2: 10, kind: 'mur' as const }],
    rooms: [
      { id: 1, name: 'A', type: 'salon' as const, points: [{ x: 10, y: 10 }, { x: 50, y: 10 }, { x: 50, y: 50 }] },
      { id: 2, name: 'B', type: 'cuisine' as const, points: [{ x: 50.2, y: 10 }, { x: 90, y: 10 }, { x: 90, y: 50 }] },
    ],
  }

  it('trouve le coin le plus proche dans le rayon', () => {
    expect(roomCornerAt({ x: 11, y: 10 }, model.rooms, plan, 20)).toEqual({ x: 10, y: 10 })
    expect(roomCornerAt({ x: 50.15, y: 10 }, model.rooms, plan, 20)).toEqual({ x: 50.2, y: 10 })
    expect(roomCornerAt({ x: 30, y: 30 }, model.rooms, plan, 20)).toBeUndefined()
  })

  it('un coin partagé bouge pour les deux pièces, sans toucher le reste ni les murs', () => {
    const next = moveRoomCorner(model, { x: 50, y: 10 }, { x: 60, y: 20 }, plan)
    expect(next.rooms[0].points).toEqual([{ x: 10, y: 10 }, { x: 60, y: 20 }, { x: 50, y: 50 }])
    expect(next.rooms[1].points[0]).toEqual({ x: 60, y: 20 })
    expect(next.rooms[1].points[1]).toEqual({ x: 90, y: 10 })
    expect(next.walls).toBe(model.walls)
  })

  it('loin de tout coin : la maquette est rendue telle quelle', () => {
    expect(moveRoomCorner(model, { x: 30, y: 30 }, { x: 40, y: 40 }, plan)).toBe(model)
  })
})

describe('couleur des pièces', () => {
  const room = (id: number, type: 'cuisine' | 'autre', color?: string) => ({ id, name: 'X', type, points: [], color })

  it('couleur choisie, sinon celle du type, et jamais de gris pour une pièce personnalisée', () => {
    expect(roomColor(room(1, 'cuisine', '#3b82f6'))).toBe('#3b82f6')
    expect(roomColor(room(1, 'cuisine'))).toBe('#f59e0b')
    expect(ROOM_COLORS.slice(0, 8)).toContain(roomColor(room(7, 'autre')))
    expect(roomColor(room(7, 'autre'))).not.toBe(roomColor(room(8, 'autre')))
  })

  it('choisir puis retirer la couleur d’une seule pièce', () => {
    const model = { ...emptyModel(), rooms: [room(1, 'cuisine'), room(2, 'autre')] }
    const colored = setRoomColor(model, 2, '#ec4899')
    expect(colored.rooms[1].color).toBe('#ec4899')
    expect(colored.rooms[0]).toBe(model.rooms[0])
    expect('color' in setRoomColor(colored, 2, undefined).rooms[1]).toBe(false)
  })
})
