import { describe, expect, it } from 'vitest'
import { addWall, removeWall } from './geometry'
import { addOpening, openingAt, openingHit, openingSegment, OPENING_SPECS, removeOpening, setOpeningWidth, wallPieces } from './openings'
import { wallBox } from './scene3d'
import { emptyModel, type PlanModel } from './types'

// Plan 1000×500 px pour 10 m (1 px = 1 cm). Mur horizontal de 6 m, épaisseur 0,2 m, hauteur 2,5 m.
const plan = { width: 1000, height: 500 }
const base = addWall({ ...emptyModel(), widthMeters: 10 }, { x: 20, y: 50 }, { x: 80, y: 50 }, 'mur', plan)
const wallId = base.walls[0].id
const wall = base.walls[0]

describe('wallPieces', () => {
  it('sans ouverture : une seule pièce, identique au mur plein', () => {
    expect(wallPieces(wall, [], plan, base)).toEqual([wallBox(wall, plan, base)])
  })

  it('une ancienne maquette sans « openings » fonctionne', () => {
    expect(base.openings).toBeUndefined()
    expect(wallPieces(wall, base.openings ?? [], plan, base)).toHaveLength(1)
  })

  it('une porte au milieu : 2 pans pleins + un linteau au-dessus', () => {
    const m = addOpening(base, wallId, 0.5, 'porte')
    const pieces = wallPieces(wall, m.openings!, plan, m)
    expect(pieces).toHaveLength(3)
    const full = pieces.filter((b) => b.sy === 2.5)
    expect(full).toHaveLength(2)
    const lintel = pieces.find((b) => b.sy < 2.5)!
    expect(lintel.sy).toBeCloseTo(2.5 - OPENING_SPECS.porte.height) // 0,45 m
    expect(lintel.cy).toBeCloseTo(OPENING_SPECS.porte.height + lintel.sy / 2)
    expect(lintel.sx).toBeCloseTo(OPENING_SPECS.porte.width)
    // la longueur totale est celle du mur plein : rien ne disparaît ni ne se chevauche
    const total = pieces.filter((b) => b.sy === 2.5).reduce((sum, b) => sum + b.sx, 0) + OPENING_SPECS.porte.width
    expect(total).toBeCloseTo(wallBox(wall, plan, base).sx)
  })

  it('une fenêtre : 2 pans + une allège en bas + un linteau en haut', () => {
    const m = addOpening(base, wallId, 0.5, 'fenetre')
    const pieces = wallPieces(wall, m.openings!, plan, m)
    expect(pieces).toHaveLength(4)
    const sill = pieces.find((b) => b.cy < 1 && b.sy < 2.5)!
    expect(sill.sy).toBeCloseTo(OPENING_SPECS.fenetre.sill)
    const lintel = pieces.find((b) => b.cy > 1.5 && b.sy < 2.5)!
    expect(lintel.sy).toBeCloseTo(2.5 - OPENING_SPECS.fenetre.sill - OPENING_SPECS.fenetre.height)
  })

  it('une ouverture au bout du mur reste dans le mur', () => {
    const m = addOpening(base, wallId, 0, 'porte')
    const pieces = wallPieces(wall, m.openings!, plan, m)
    const wallStart = wallBox(wall, plan, base).cx - wallBox(wall, plan, base).sx / 2
    pieces.forEach((b) => expect(b.cx - b.sx / 2).toBeGreaterThanOrEqual(wallStart - 1e-9))
  })

  it('les ouvertures des autres murs ne comptent pas', () => {
    const m = addOpening(base, wallId + 99, 0.5, 'porte')
    expect(wallPieces(wall, m.openings!, plan, m)).toHaveLength(1)
  })
})

describe('addOpening / removeOpening', () => {
  it('ajoute avec le prochain identifiant et borne t entre 0 et 1', () => {
    const m = addOpening(base, wallId, 1.7, 'porte')
    expect(m.openings![0]).toMatchObject({ wallId, t: 1, kind: 'porte', width: OPENING_SPECS.porte.width })
    expect(m.nextId).toBe(base.nextId + 1)
  })

  it('retire par identifiant', () => {
    const m = addOpening(base, wallId, 0.5, 'porte')
    expect(removeOpening(m, m.openings![0].id).openings).toHaveLength(0)
  })

  it('supprimer un mur supprime ses ouvertures', () => {
    const m = addOpening(base, wallId, 0.5, 'porte')
    expect(removeWall(m, wallId).openings).toHaveLength(0)
  })
})

describe('openingAt / openingHit', () => {
  it('trouve le mur touché et la position le long du mur', () => {
    const hit = openingAt({ x: 50, y: 51 }, base, plan, 24)
    expect(hit?.wallId).toBe(wallId)
    expect(hit?.t).toBeCloseTo(0.5)
  })

  it('rien quand le toucher est loin des murs', () => {
    expect(openingAt({ x: 50, y: 90 }, base, plan, 24)).toBeUndefined()
  })

  it('retrouve une ouverture déjà posée', () => {
    const m: PlanModel = addOpening(base, wallId, 0.5, 'fenetre')
    expect(openingHit({ x: 51, y: 50 }, m, plan, 24)?.id).toBe(m.openings![0].id)
    expect(openingHit({ x: 25, y: 50 }, m, plan, 24)).toBeUndefined()
  })
})

describe('openingSegment', () => {
  it('trait de la largeur de la porte, centré sur le mur (en % de l’image)', () => {
    const m = addOpening(base, wallId, 0.5, 'porte')
    const seg = openingSegment(m.openings![0], wall, plan, m)
    // 0,9 m sur un mur de 6 m allant de x = 20 % à 80 % : de 45,5 % à 54,5 %
    expect(seg.x1).toBeCloseTo(45.5)
    expect(seg.x2).toBeCloseTo(54.5)
    expect(seg.y1).toBeCloseTo(50)
    expect(seg.y2).toBeCloseTo(50)
  })

  it('reste dans le mur quand l’ouverture est au bout', () => {
    const m = addOpening(base, wallId, 0, 'porte')
    const seg = openingSegment(m.openings![0], wall, plan, m)
    expect(seg.x1).toBeCloseTo(20)
    expect(seg.x2).toBeCloseTo(29)
  })
})

describe('baie vitrée et largeur réglable', () => {
  it('une baie vitrée est large et va du sol à 2,1 m', () => {
    expect(OPENING_SPECS.baie).toMatchObject({ width: 2.4, sill: 0, height: 2.1 })
  })

  it('la largeur d’une ouverture se règle (entre 0,4 et 6 m)', () => {
    const m = addOpening({ ...emptyModel(), widthMeters: 10 }, 1, 0.5, 'baie')
    expect(setOpeningWidth(m, m.openings![0].id, 3).openings![0].width).toBe(3)
    expect(setOpeningWidth(m, m.openings![0].id, 20).openings![0].width).toBe(6)
    expect(setOpeningWidth(m, m.openings![0].id, 0.1).openings![0].width).toBe(0.4)
  })
})
