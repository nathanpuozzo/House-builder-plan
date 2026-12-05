import { describe, expect, it } from 'vitest'
import { addWall, MIN_WALL_PX, removeWall, snapPoint, wallAt } from './geometry'
import { emptyModel, type Wall } from './types'

const plan = { width: 1000, height: 500 }
const wall: Wall = { id: 1, x1: 10, y1: 10, x2: 50, y2: 10, kind: 'mur' }

describe('snapPoint', () => {
  it("s'aimante à une extrémité de mur proche", () => {
    expect(snapPoint({ x: 10.5, y: 10.4 }, [wall], plan, 24)).toEqual({ x: 10, y: 10 })
  })

  it("laisse un point éloigné inchangé", () => {
    expect(snapPoint({ x: 30, y: 40 }, [wall], plan, 24)).toEqual({ x: 30, y: 40 })
  })

  it("s'aligne sur l'horizontale quand l'écart d'angle est faible (≈1°)", () => {
    expect(snapPoint({ x: 60, y: 21.5 }, [], plan, 24, { x: 20, y: 20 })).toEqual({ x: 60, y: 20 })
  })

  it("s'aligne sur la verticale quand l'écart d'angle est faible", () => {
    expect(snapPoint({ x: 21, y: 80 }, [], plan, 24, { x: 20, y: 20 })).toEqual({ x: 20, y: 80 })
  })

  it("ne s'aligne pas quand l'angle est franc (≈14°)", () => {
    expect(snapPoint({ x: 60, y: 40 }, [], plan, 24, { x: 20, y: 20 })).toEqual({ x: 60, y: 40 })
  })

  it("n'aligne rien si l'aimantation orthogonale est désactivée", () => {
    expect(snapPoint({ x: 60, y: 21.5 }, [], plan, 24, { x: 20, y: 20 }, false)).toEqual({ x: 60, y: 21.5 })
  })

  it("une extrémité à portée l'emporte sur l'alignement orthogonal", () => {
    // sans extrémité, ce point serait aligné sur y = 10.5 (ancre) ; avec l'extrémité (50,10) à 2 px, c'est elle qui gagne
    expect(snapPoint({ x: 50.2, y: 10.4 }, [wall], plan, 24, { x: 20, y: 10.5 })).toEqual({ x: 50, y: 10 })
  })
})

describe('wallAt', () => {
  it('trouve un mur proche du point', () => {
    expect(wallAt({ x: 30, y: 10.5 }, [wall], plan, 24)).toBe(wall)
  })

  it('ne trouve rien quand le point est loin', () => {
    expect(wallAt({ x: 30, y: 30 }, [wall], plan, 24)).toBeUndefined()
  })
})

describe('addWall', () => {
  it('ajoute un mur avec le prochain identifiant, sans modifier le modèle de départ', () => {
    const base = emptyModel()
    const next = addWall(base, { x: 10, y: 10 }, { x: 50, y: 10 }, 'mur', plan)
    expect(next.walls).toHaveLength(1)
    expect(next.walls[0]).toEqual({ id: 1, x1: 10, y1: 10, x2: 50, y2: 10, kind: 'mur' })
    expect(next.nextId).toBe(2)
    expect(base.walls).toHaveLength(0)
    expect(base.nextId).toBe(1)
  })

  it('ignore un double toucher (début = fin)', () => {
    const base = emptyModel()
    expect(addWall(base, { x: 10, y: 10 }, { x: 10, y: 10 }, 'mur', plan)).toBe(base)
  })

  it(`ignore un mur plus court que ${MIN_WALL_PX} pixels`, () => {
    const base = emptyModel()
    // 0,2 % de 1000 px = 2 px
    expect(addWall(base, { x: 10, y: 10 }, { x: 10.2, y: 10 }, 'mur', plan)).toBe(base)
  })

  it('ignore un mur en double, y compris tracé dans le sens inverse', () => {
    const one = addWall(emptyModel(), { x: 10, y: 10 }, { x: 50, y: 10 }, 'mur', plan)
    expect(addWall(one, { x: 10, y: 10 }, { x: 50, y: 10 }, 'cloison', plan)).toBe(one)
    expect(addWall(one, { x: 50, y: 10 }, { x: 10, y: 10 }, 'mur', plan)).toBe(one)
  })
})

describe('removeWall', () => {
  it("retire le mur d'après son identifiant", () => {
    const one = addWall(emptyModel(), { x: 10, y: 10 }, { x: 50, y: 10 }, 'mur', plan)
    expect(removeWall(one, 1).walls).toHaveLength(0)
  })

  it("laisse les murs intacts si l'identifiant est inconnu", () => {
    const one = addWall(emptyModel(), { x: 10, y: 10 }, { x: 50, y: 10 }, 'mur', plan)
    expect(removeWall(one, 99).walls).toEqual(one.walls)
  })
})
