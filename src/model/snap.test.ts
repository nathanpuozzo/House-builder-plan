import { describe, expect, it } from 'vitest'
import { objectHalfExtents, snapObject, snapPlacement } from './snap'
import { emptyModel, type ModelObject, type Wall } from './types'

// Plan 1000×500 px pour 10 m : 1 % en x = 0,1 m ; 1 % en y = 0,05 m ; 1 px = 0,01 m
const plan = { width: 1000, height: 500 }
const model = { ...emptyModel(), widthMeters: 10 }
const wall = (x1: number, y1: number, x2: number, y2: number, id = 1): Wall => ({ id, x1, y1, x2, y2, kind: 'mur' })
const base = { rotation: 0, objects: [] as ModelObject[], walls: [] as Wall[], plan, model, radiusPx: 24 }
const at = (id: number, type: ModelObject['type'], x: number, y: number): ModelObject => ({ id, type, x, y, rotation: 0 })

describe('objectHalfExtents', () => {
  it('lit : 2,0 × 1,6 → demi-étendues 1,0 et 0,8, échangées à 90°', () => {
    const a = objectHalfExtents('lit', 0)
    expect(a.hx).toBeCloseTo(1.0)
    expect(a.hz).toBeCloseTo(0.8)
    const b = objectHalfExtents('lit', 90)
    expect(b.hx).toBeCloseTo(0.8)
    expect(b.hz).toBeCloseTo(1.0)
  })
})

describe('snapObject — murs', () => {
  const vertical = [wall(50, 20, 50, 80)] // mur plein à x = 5 m, épaisseur 0,2 m

  it('colle la face de l’objet contre la face du mur', () => {
    // face gauche du mur à 4,9 m → centre du lit à 4,9 − 1,0 = 3,9 m = 39 %
    const p = snapObject({ ...base, type: 'lit', p: { x: 40, y: 50 }, walls: vertical })
    expect(p.x).toBeCloseTo(39)
    expect(p.y).toBeCloseTo(50)
  })

  it('ne change rien quand le mur est trop loin', () => {
    expect(snapObject({ ...base, type: 'lit', p: { x: 45, y: 50 }, walls: vertical })).toEqual({ x: 45, y: 50 })
  })

  it('ignore un mur dont l’objet est trop loin le long du mur', () => {
    const short = [wall(50, 20, 50, 40)] // z de 1,0 à 2,0 m
    expect(snapObject({ ...base, type: 'lit', p: { x: 40, y: 80 }, walls: short })).toEqual({ x: 40, y: 80 })
  })

  it('prend le candidat le plus proche quand il y en a deux', () => {
    const two = [wall(30, 0, 30, 100, 1), wall(60, 0, 60, 100, 2)]
    // candidats : 3,0+0,1+1,0 = 4,1 m et 6,0−0,1−1,0 = 4,9 m ; objet à 4,55 m → 4,9 m
    const p = snapObject({ ...base, type: 'lit', p: { x: 45.5, y: 50 }, walls: two, radiusPx: 50 })
    expect(p.x).toBeCloseTo(49)
  })

  it('colle aussi contre un mur horizontal', () => {
    const horizontal = [wall(10, 50, 90, 50)] // z = 2,5 m, x de 1 à 9 m
    // face haute à 2,4 m → centre du lit (demi-profondeur 0,8) à 1,6 m = 32 %
    const p = snapObject({ ...base, type: 'lit', p: { x: 50, y: 33 }, walls: horizontal })
    expect(p.y).toBeCloseTo(32)
    expect(p.x).toBeCloseTo(50)
  })

  it('tient compte de la rotation (90° : demi-largeur 0,8)', () => {
    const p = snapObject({ ...base, type: 'lit', rotation: 90, p: { x: 42, y: 50 }, walls: vertical })
    expect(p.x).toBeCloseTo(41) // 4,9 − 0,8 = 4,1 m
  })

  it('ignore un mur en biais', () => {
    const diagonal = [wall(10, 10, 60, 60)]
    expect(snapObject({ ...base, type: 'lit', p: { x: 30, y: 30 }, walls: diagonal })).toEqual({ x: 30, y: 30 })
  })

  it('reste dans le plan (0–100 %)', () => {
    const edge = [wall(10, 0, 10, 100)] // x = 1 m ; candidat gauche = −0,1 m
    const p = snapObject({ ...base, type: 'lit', p: { x: 0.5, y: 50 }, walls: edge })
    expect(p.x).toBe(0)
  })
})

describe('snapObject — autres objets', () => {
  const commode = at(1, 'commode', 50, 50) // 1,0 × 0,5 m en (5 ; 2,5)

  it('se colle à côté d’un autre objet et aligne les centres', () => {
    // adjacent : 5 + 0,5 + 1,0 = 6,5 m ; centres alignés en z
    const p = snapObject({ ...base, type: 'lit', p: { x: 66, y: 51 }, objects: [commode] })
    expect(p.x).toBeCloseTo(65)
    expect(p.y).toBeCloseTo(50)
  })

  it('ignore l’objet lui-même', () => {
    const p = snapObject({ ...base, type: 'commode', p: { x: 50.5, y: 50 }, objects: [commode], ignoreId: 1 })
    expect(p).toEqual({ x: 50.5, y: 50 })
  })

  it('un petit objet (TV) ne s’aimante pas aux côtés d’un meuble', () => {
    const p = snapObject({ ...base, type: 'tv', p: { x: 62, y: 50 }, objects: [commode] })
    expect(p).toEqual({ x: 62, y: 50 })
  })
})

describe('snapPlacement — le dos contre le mur', () => {
  const horizontal = [wall(10, 50, 90, 50)] // z = 2,5 m
  const vertical = [wall(50, 20, 50, 80)] // x = 5 m

  it('commode au-dessus d’un mur horizontal : dos vers le mur (180°)', () => {
    const r = snapPlacement({ ...base, type: 'commode', p: { x: 50, y: 47 }, walls: horizontal })
    expect(r.rotation).toBe(180)
    expect(r.p.y).toBeCloseTo(43) // 2,4 − 0,25 = 2,15 m
  })

  it('commode sous un mur horizontal : dos vers le mur (0°)', () => {
    const r = snapPlacement({ ...base, type: 'commode', rotation: 180, p: { x: 50, y: 53 }, walls: horizontal })
    expect(r.rotation).toBe(0)
    expect(r.p.y).toBeCloseTo(57) // 2,6 + 0,25 = 2,85 m
  })

  it('canapé à gauche d’un mur vertical : dos vers l’est (90°)', () => {
    const r = snapPlacement({ ...base, type: 'canape', p: { x: 46.5, y: 50 }, walls: vertical })
    expect(r.rotation).toBe(90)
  })

  it('canapé à droite d’un mur vertical : dos vers l’ouest (270°)', () => {
    const r = snapPlacement({ ...base, type: 'canape', p: { x: 53.5, y: 50 }, walls: vertical })
    expect(r.rotation).toBe(270)
  })

  it('une table garde son sens', () => {
    const r = snapPlacement({ ...base, type: 'table', rotation: 90, p: { x: 50, y: 47 }, walls: horizontal })
    expect(r.rotation).toBe(90)
  })

  it('loin d’un mur, le sens ne change pas', () => {
    const r = snapPlacement({ ...base, type: 'commode', rotation: 90, p: { x: 20, y: 20 }, walls: horizontal })
    expect(r.rotation).toBe(90)
    expect(r.p).toEqual({ x: 20, y: 20 })
  })

  it('tient compte d’une taille personnalisée', () => {
    const r = snapPlacement({ ...base, type: 'commode', size: { d: 1.0 }, p: { x: 50, y: 45 }, walls: horizontal, radiusPx: 40 })
    expect(r.rotation).toBe(180)
    expect(r.p.y).toBeCloseTo(38) // 2,4 − 0,5 = 1,9 m
  })
})
