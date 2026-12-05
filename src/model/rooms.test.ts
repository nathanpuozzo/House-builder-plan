import { describe, expect, it } from 'vitest'
import {
  addRoom,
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
