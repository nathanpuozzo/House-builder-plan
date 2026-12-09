import { describe, expect, it } from 'vitest'
import { canStackOn, levelOf, offsetToPercent, stackLevels, stackOf, type FloorPlan } from './floors'
import { emptyModel } from './types'

const plan = (id: number, floorOf?: number, createdAt = id, widthMeters = 12): FloorPlan => ({
  id,
  name: 'P' + id,
  width: 1000,
  height: 500,
  model: { ...emptyModel(), widthMeters },
  floorOf,
  createdAt,
})

describe('levelOf', () => {
  it('une base est au niveau 0, son étage au niveau 1', () => {
    const plans = [plan(1), plan(2, 1)]
    expect(levelOf(plans, 1)).toBe(0)
    expect(levelOf(plans, 2)).toBe(1)
  })

  it('une boucle est coupée : les deux plans redeviennent des bases', () => {
    const plans = [plan(1, 2), plan(2, 1)]
    expect(levelOf(plans, 1)).toBe(0)
    expect(levelOf(plans, 2)).toBe(0)
  })

  it('un lien vers un plan supprimé est ignoré', () => {
    expect(levelOf([plan(2, 99)], 2)).toBe(0)
  })
})

describe('stackOf', () => {
  it('donne la pile du rez vers le haut, depuis le rez comme depuis l’étage', () => {
    const plans = [plan(1), plan(2, 1), plan(3)]
    expect(stackOf(plans, 1).map((p) => p.id)).toEqual([1, 2])
    expect(stackOf(plans, 2).map((p) => p.id)).toEqual([1, 2])
    expect(stackOf(plans, 3).map((p) => p.id)).toEqual([3])
  })

  it('deux étages sur le même rez : le plus ancien seul', () => {
    const plans = [plan(1), plan(2, 1, 20), plan(3, 1, 10)]
    expect(stackOf(plans, 1).map((p) => p.id)).toEqual([1, 3])
  })

  it('une boucle ne bloque pas', () => {
    const plans = [plan(1, 2), plan(2, 1)]
    expect(stackOf(plans, 1).length).toBeGreaterThan(0)
  })
})

describe('canStackOn', () => {
  const plans = [plan(1), plan(2, 1), plan(3)]
  it('refuse soi-même', () => expect(canStackOn(plans, 1, 1)).toBe(false))
  it('refuse un plan déjà au-dessus (boucle)', () => expect(canStackOn(plans, 1, 2)).toBe(false))
  it('accepte un autre plan', () => expect(canStackOn(plans, 3, 1)).toBe(true))
})

describe('stackLevels', () => {
  it('l’étage est posé à la hauteur des murs du rez, avec la largeur et la taille du rez', () => {
    const rez = plan(1, undefined, 1, 12)
    const etage = { ...plan(2, 1, 2, 8), width: 900, height: 450 }
    const levels = stackLevels([rez, etage])
    expect(levels[0].offsetY).toBe(0)
    expect(levels[1].offsetY).toBe(2.5)
    expect(levels[1].model.widthMeters).toBe(12)
    expect(levels[1].size).toEqual({ width: 1000, height: 500 })
  })

  it('un niveau sans maquette compte la hauteur par défaut', () => {
    const levels = stackLevels([{ ...plan(1), model: undefined }, plan(2, 1)])
    expect(levels[1].offsetY).toBe(2.5)
    expect(levels[0].model.walls).toEqual([])
  })
})

describe('décalage d’un étage', () => {
  it('le rez n’est jamais décalé, l’étage prend son décalage en mètres', () => {
    const rez = plan(1)
    const etage = { ...plan(2, 1), floorOffset: { x: 1.5, z: -2 } }
    const levels = stackLevels([rez, etage])
    expect(levels[0].shift).toEqual({ x: 0, z: 0 })
    expect(levels[1].shift).toEqual({ x: 1.5, z: -2 })
  })

  it('sans décalage enregistré, l’étage est à zéro', () => {
    expect(stackLevels([plan(1), plan(2, 1)])[1].shift).toEqual({ x: 0, z: 0 })
  })

  it('les décalages s’additionnent d’étage en étage', () => {
    const levels = stackLevels([plan(1), { ...plan(2, 1), floorOffset: { x: 1, z: 1 } }, { ...plan(3, 2), floorOffset: { x: 2, z: 0 } }])
    expect(levels[2].shift).toEqual({ x: 3, z: 1 })
  })

  it('offsetToPercent : 1,2 m sur une image de 12 m de large = 10 % ; l’axe vertical suit le rapport de l’image', () => {
    const p = offsetToPercent({ x: 1.2, z: 0.6 }, { width: 1000, height: 500 }, 12)
    expect(p.x).toBeCloseTo(10)
    expect(p.y).toBeCloseTo(10) // image de 12 m x 6 m : 0,6 m = 10 %
  })
})
