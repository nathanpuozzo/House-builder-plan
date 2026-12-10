import { describe, expect, it } from 'vitest'
import {
  addObject,
  effectiveSize,
  elevationOf,
  floorHoles,
  isStackable,
  isSupport,
  moveObject,
  objectAt,
  objectBoxes,
  OBJECT_SPECS,
  removeObject,
  rotateObject,
  updateObject,
} from './objects'
import { emptyModel, type ModelObject, type Room } from './types'

const plan = { width: 1000, height: 500 }
const model = { ...emptyModel(), widthMeters: 10 }
const obj = (type: ModelObject['type'], rotation: ModelObject['rotation'] = 0): ModelObject => ({
  id: 1,
  type,
  x: 50,
  y: 50,
  rotation,
})

describe('objectBoxes', () => {
  it('un escalier a 10 marches dont la hauteur croît de 0,25 à 2,5 m', () => {
    const boxes = objectBoxes(obj('escalier'), plan, model)
    expect(boxes).toHaveLength(10)
    expect(boxes[0].sy).toBeCloseTo(0.25)
    expect(boxes[9].sy).toBeCloseTo(2.5)
    boxes.forEach((b) => expect(b.cy).toBeCloseTo(b.sy / 2))
  })

  it('les marches avancent le long de la profondeur', () => {
    const boxes = objectBoxes(obj('escalier'), plan, model)
    expect(boxes[9].cz).toBeGreaterThan(boxes[0].cz)
  })

  it('une TV = écran large et plat + pied, centrés sur le point', () => {
    const boxes = objectBoxes(obj('tv'), plan, model)
    expect(boxes.length).toBeGreaterThanOrEqual(2)
    const screen = boxes.find((b) => b.sx === OBJECT_SPECS.tv.w)!
    expect(screen.cx).toBeCloseTo(5)
    expect(screen.cz).toBeCloseTo(2.5)
    expect(screen.sy).toBeGreaterThan(0.3)
    expect(screen.sz).toBeLessThan(0.1) // écran plat
  })

  it('un canapé = assise, dossier et accoudoirs', () => {
    expect(objectBoxes(obj('canape'), plan, model).length).toBeGreaterThanOrEqual(4)
  })

  it('un lit = cadre, matelas, tête de lit et deux oreillers', () => {
    expect(objectBoxes(obj('lit'), plan, model).length).toBeGreaterThanOrEqual(5)
  })

  it('une table basse = plateau + 4 pieds', () => {
    expect(objectBoxes(obj('table-basse'), plan, model)).toHaveLength(5)
  })

  it('une étagère = montants, fond et plusieurs tablettes', () => {
    expect(objectBoxes(obj('etagere'), plan, model).length).toBeGreaterThanOrEqual(7)
  })

  it('plus aucun de ces objets n’est un simple cube', () => {
    const minParts = { table: 5, cuisine: 5, baignoire: 5, douche: 4, wc: 3, bureau: 7, lampe: 3, plante: 3 } as const
    for (const [type, n] of Object.entries(minParts)) {
      expect(objectBoxes(obj(type as ModelObject['type']), plan, model).length, type).toBeGreaterThanOrEqual(n)
    }
  })

  it('le bureau porte un écran qui dépasse du plateau', () => {
    const top = Math.max(...objectBoxes(obj('bureau'), plan, model).map((b) => b.cy + b.sy / 2))
    expect(top).toBeGreaterThan(OBJECT_SPECS.bureau.h + 0.3)
  })

  it('chaque meuble reste dans son empreinte et sous sa hauteur', () => {
    // éléments qui dépassent volontairement : écran, pommeau de douche, réservoir, robinet
    const extra: Partial<Record<keyof typeof OBJECT_SPECS, number>> = { bureau: 0.5, douche: 1.9, wc: 0.5, baignoire: 0.2, evier: 0.25 }
    for (const type of Object.keys(OBJECT_SPECS) as (keyof typeof OBJECT_SPECS)[]) {
      const spec = OBJECT_SPECS[type]
      for (const b of objectBoxes(obj(type), plan, model)) {
        const lx = Math.abs(b.cx - 5) + b.sx / 2
        const lz = Math.abs(b.cz - 2.5) + b.sz / 2
        expect(lx, type + ' largeur').toBeLessThanOrEqual(spec.w / 2 + 0.05)
        expect(lz, type + ' profondeur').toBeLessThanOrEqual(spec.d / 2 + 0.05)
        expect(b.cy + b.sy / 2, type + ' hauteur').toBeLessThanOrEqual(spec.h + (extra[type] ?? 0) + 1e-6)
        expect(b.cy - b.sy / 2, type + ' sous le sol').toBeGreaterThanOrEqual(-1e-6)
      }
    }
  })

  it('une rotation de 90° tourne la boîte de -π/2', () => {
    expect(objectBoxes(obj('tv', 90), plan, model)[0].rotY).toBeCloseTo(-Math.PI / 2)
  })

  it("la rotation de l'escalier tourne aussi le décalage des marches", () => {
    const boxes = objectBoxes(obj('escalier', 90), plan, model)
    // à 90°, la profondeur locale (z) devient l'axe x du monde : les marches s'étalent en x, pas en z
    expect(Math.abs(boxes[9].cx - boxes[0].cx)).toBeGreaterThan(1)
    expect(boxes[9].cz).toBeCloseTo(boxes[0].cz)
  })
})

describe('empilement', () => {
  const at = (id: number, type: ModelObject['type'], x: number, y: number, rotation: ModelObject['rotation'] = 0): ModelObject => ({
    id,
    type,
    x,
    y,
    rotation,
  })
  const withObjects = (objects: ModelObject[]) => ({ ...model, objects })

  it('une TV au centre d’une commode est posée à la hauteur de la commode', () => {
    const m = withObjects([at(1, 'commode', 50, 50), at(2, 'tv', 50, 50)])
    expect(elevationOf(m.objects[1], plan, m)).toBeCloseTo(OBJECT_SPECS.commode.h)
  })

  it('la boîte de la TV est soulevée de cette hauteur', () => {
    const m = withObjects([at(1, 'commode', 50, 50), at(2, 'tv', 50, 50)])
    const boxes = objectBoxes(m.objects[1], plan, m)
    expect(Math.min(...boxes.map((b) => b.cy - b.sy / 2))).toBeCloseTo(OBJECT_SPECS.commode.h)
    expect(Math.max(...boxes.map((b) => b.cy + b.sy / 2))).toBeCloseTo(OBJECT_SPECS.commode.h + OBJECT_SPECS.tv.h)
  })

  it('une TV hors de la commode reste au sol', () => {
    // la commode fait 1,0 m de large : 0,8 m du centre (8 % de 10 m) est en dehors
    const m = withObjects([at(1, 'commode', 50, 50), at(2, 'tv', 58, 50)])
    expect(elevationOf(m.objects[1], plan, m)).toBe(0)
  })

  it('la rotation du meuble tourne aussi la zone où l’on peut poser', () => {
    // commode tournée de 90° : large (1,0 m) le long de z, profonde (0,5 m) le long de x
    // 8 % en y = 0,4 m le long de la grande longueur (demi-longueur 0,5 m) : dessus
    const along = withObjects([at(1, 'commode', 50, 50, 90), at(2, 'tv', 50, 58)])
    expect(elevationOf(along.objects[1], plan, along)).toBeCloseTo(OBJECT_SPECS.commode.h)
    // 20 % en y = 1,0 m : dehors
    const far = withObjects([at(1, 'commode', 50, 50, 90), at(2, 'tv', 50, 70)])
    expect(elevationOf(far.objects[1], plan, far)).toBe(0)
    // 3 % en x = 0,3 m en travers (demi-profondeur 0,25 m) : dehors
    const side = withObjects([at(1, 'commode', 50, 50, 90), at(2, 'tv', 53, 50)])
    expect(elevationOf(side.objects[1], plan, side)).toBe(0)
  })

  it('un objet non empilable (lit) reste au sol, même sur un meuble', () => {
    const m = withObjects([at(1, 'commode', 50, 50), at(2, 'lit', 50, 50)])
    expect(elevationOf(m.objects[1], plan, m)).toBe(0)
  })

  it('un meuble n’est pas empilé sur un autre meuble', () => {
    const m = withObjects([at(1, 'table', 50, 50), at(2, 'commode', 50, 50)])
    expect(elevationOf(m.objects[1], plan, m)).toBe(0)
  })

  it('sur deux meubles qui se chevauchent, on prend le plus haut', () => {
    const m = withObjects([at(1, 'table-basse', 50, 50), at(2, 'commode', 50, 50), at(3, 'lampe', 50, 50)])
    expect(elevationOf(m.objects[2], plan, m)).toBeCloseTo(OBJECT_SPECS.commode.h)
  })

  it('un objet ne se pose pas sur lui-même', () => {
    const m = withObjects([at(1, 'lampe', 50, 50)])
    expect(elevationOf(m.objects[0], plan, m)).toBe(0)
  })

  it('isSupport / isStackable', () => {
    expect(isSupport('commode')).toBe(true)
    expect(isSupport('tv')).toBe(false)
    expect(isStackable('tv')).toBe(true)
    expect(isStackable('lit')).toBe(false)
  })
})

describe('rotateObject', () => {
  it('enchaîne 0 → 90 → 180 → 270 → 0', () => {
    let m = { ...model, objects: [obj('tv')] }
    const seen: number[] = []
    for (let i = 0; i < 4; i++) {
      m = rotateObject(m, 1)
      seen.push(m.objects[0].rotation)
    }
    expect(seen).toEqual([90, 180, 270, 0])
  })
})

describe('rotation libre', () => {
  it('un objet à 45° est tourné de −π/4 autour de la verticale', () => {
    const boxes = objectBoxes(obj('tv', 45), plan, model)
    expect(boxes[0].rotY).toBeCloseTo(-Math.PI / 4)
  })

  it('rotateObject ajoute 90° à un angle libre, modulo 360', () => {
    const m = rotateObject({ ...model, objects: [obj('tv', 300)] }, 1)
    expect(m.objects[0].rotation).toBe(30)
  })

  it('updateObject règle un angle libre, ramené entre 0 et 360', () => {
    const m = { ...model, objects: [obj('tv')] }
    expect(updateObject(m, 1, { rotation: 45 }).objects[0].rotation).toBe(45)
    expect(updateObject(m, 1, { rotation: -15 }).objects[0].rotation).toBe(345)
    expect(updateObject(m, 1, { rotation: 375 }).objects[0].rotation).toBe(15)
  })

  it('updateObject déplace x et y sans toucher au reste', () => {
    const m = { ...model, objects: [obj('tv', 90)] }
    const next = updateObject(m, 1, { x: 10, y: 20 }).objects[0]
    expect(next).toMatchObject({ x: 10, y: 20, rotation: 90 })
  })
})

describe('addObject / removeObject', () => {
  it('ajoute avec le prochain identifiant', () => {
    const next = addObject(emptyModel(), 'lit', { x: 30, y: 40 })
    expect(next.objects[0]).toEqual({ id: 1, type: 'lit', x: 30, y: 40, rotation: 0 })
    expect(next.nextId).toBe(2)
  })

  it('retire par identifiant', () => {
    const one = addObject(emptyModel(), 'lit', { x: 30, y: 40 })
    expect(removeObject(one, 1).objects).toHaveLength(0)
  })
})

describe('objectAt', () => {
  const objects: ModelObject[] = [
    { id: 1, type: 'lit', x: 20, y: 20, rotation: 0 },
    { id: 2, type: 'tv', x: 60, y: 60, rotation: 0 },
  ]

  it('trouve le premier objet touché', () => {
    expect(objectAt({ x: 21, y: 21 }, objects, plan, 24)).toBe(objects[0])
  })

  it('ne trouve rien quand le toucher est loin', () => {
    expect(objectAt({ x: 40, y: 90 }, objects, plan, 24)).toBeUndefined()
  })
})

describe('moveObject', () => {
  const two = { ...model, objects: [obj('lit'), { ...obj('tv'), id: 2 }] }

  it('déplace uniquement l’objet visé', () => {
    const next = moveObject(two, 2, { x: 10, y: 20 })
    expect(next.objects[1]).toMatchObject({ id: 2, x: 10, y: 20 })
    expect(next.objects[0]).toBe(two.objects[0])
  })

  it('un identifiant inconnu ne change rien (même objet)', () => {
    expect(moveObject(two, 99, { x: 1, y: 1 })).toBe(two)
  })
})

describe('tailles réglables', () => {
  it('sans réglage, la taille est celle du modèle', () => {
    expect(effectiveSize(obj('table'))).toEqual({ w: 1.6, d: 0.9, h: 0.75 })
  })

  it('une taille personnalisée remplace seulement les valeurs données', () => {
    expect(effectiveSize({ ...obj('table'), size: { w: 3 } })).toEqual({ w: 3, d: 0.9, h: 0.75 })
  })

  it('une cuisine de 4 m a des boîtes sur 4 m, une seule fois', () => {
    const boxes = objectBoxes({ ...obj('cuisine'), size: { w: 4 } }, plan, model)
    const xs = boxes.flatMap((b) => [b.cx - b.sx / 2, b.cx + b.sx / 2])
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(4)
  })

  it('une table de 3 m a ses pieds aux coins', () => {
    const boxes = objectBoxes({ ...obj('table'), size: { w: 3 } }, plan, model)
    const legs = boxes.filter((b) => b.sy > 0.5)
    expect(legs).toHaveLength(4)
    expect(Math.max(...legs.map((b) => Math.abs(b.cx - 5)))).toBeGreaterThan(1.3)
  })

  it('un objet empilé suit la hauteur réglée du support', () => {
    const m = { ...model, objects: [{ ...obj('commode'), size: { h: 1.2 } }, { ...obj('lampe'), id: 2 }] }
    expect(elevationOf(m.objects[1], plan, m)).toBeCloseTo(1.2)
  })

  it('updateObject change la taille de l’objet visé', () => {
    const m = { ...model, objects: [obj('table')] }
    expect(updateObject(m, 1, { size: { w: 2.4 } }).objects[0].size).toEqual({ w: 2.4 })
  })

  it('updateObject borne les tailles entre 0,2 m et 8 m', () => {
    const m = { ...model, objects: [obj('table')] }
    expect(updateObject(m, 1, { size: { w: 20, d: 0.01 } }).objects[0].size).toEqual({ w: 8, d: 0.2 })
  })
})

describe('trémie (trou dans le sol avec rambarde)', () => {
  const room: Room = { id: 9, name: 'Chambre', type: 'chambre', points: [{ x: 10, y: 10 }, { x: 90, y: 10 }, { x: 90, y: 90 }, { x: 10, y: 90 }] }

  it('la trémie ne dessine plus de rambarde : seulement un liseré au ras du sol', () => {
    const boxes = objectBoxes(obj('tremie'), plan, model)
    expect(boxes.length).toBeGreaterThan(0)
    expect(Math.max(...boxes.map((b) => b.cy + b.sy / 2))).toBeLessThan(0.1)
  })

  it('une rambarde = 2 montants, une main courante et une lisse basse, sur sa longueur', () => {
    const boxes = objectBoxes(obj('rambarde'), plan, model)
    expect(boxes).toHaveLength(4)
    expect(Math.max(...boxes.map((b) => b.cy + b.sy / 2))).toBeCloseTo(OBJECT_SPECS.rambarde.h, 1)
    expect(Math.max(...boxes.map((b) => b.sx))).toBeCloseTo(OBJECT_SPECS.rambarde.w, 1)
  })

  it('le trou est un rectangle de la taille réglée, centré sur l’objet', () => {
    const t = { ...obj('tremie'), size: { w: 1, d: 2 } }
    const [hole] = floorHoles(room, { ...model, objects: [t] }, plan)
    expect(hole).toHaveLength(4)
    const xs = hole.map((p) => p.x)
    const zs = hole.map((p) => p.z)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1)
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(2)
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(5) // 50 % de 10 m
  })

  it('la rotation de 90° échange largeur et profondeur', () => {
    const t = { ...obj('tremie', 90), size: { w: 1, d: 2 } }
    const [hole] = floorHoles(room, { ...model, objects: [t] }, plan)
    const xs = hole.map((p) => p.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2)
  })

  it('une trémie qui sort de la pièce ne perce pas le sol', () => {
    const dehors = { ...obj('tremie'), x: 12, y: 50 }
    expect(floorHoles(room, { ...model, objects: [dehors] }, plan)).toEqual([])
  })

  it('les autres objets ne percent rien', () => {
    expect(floorHoles(room, { ...model, objects: [obj('lit')] }, plan)).toEqual([])
  })
})

describe('éléments de cuisine', () => {
  const kitchen = ['plan-travail', 'evier', 'taque', 'colonne', 'frigo'] as const
  const COOKTOP = '#2b2d33'
  const BASIN = '#8b9299'
  const colors = (type: (typeof kitchen)[number]) => objectBoxes(obj(type), plan, model).map((b) => b.color)

  it('seul l’évier a une cuve et seule la taque a des feux', () => {
    expect(colors('evier')).toContain(BASIN)
    expect(colors('taque')).toContain(COOKTOP)
    for (const type of ['plan-travail', 'colonne', 'frigo'] as const) {
      expect(colors(type)).not.toContain(BASIN)
      expect(colors(type)).not.toContain(COOKTOP)
    }
  })

  it('un plan de travail allongé est couvert sur toute sa longueur, avec une porte tous les 60 cm', () => {
    const boxes = objectBoxes({ ...obj('plan-travail'), size: { w: 3 } }, plan, model)
    expect(Math.max(...boxes.map((b) => b.sx))).toBeCloseTo(3)
    expect(boxes.filter((b) => b.sy === 0.03 && b.sx === 0.2)).toHaveLength(5)
  })

  it('colonne et frigo montent haut, les meubles bas restent à 90 cm', () => {
    const top = (type: (typeof kitchen)[number]) => Math.max(...objectBoxes(obj(type), plan, model).map((b) => b.cy + b.sy / 2))
    expect(top('colonne')).toBeCloseTo(2.1)
    expect(top('frigo')).toBeCloseTo(2.1)
    expect(top('plan-travail')).toBeCloseTo(0.88)
    expect(top('taque')).toBeLessThanOrEqual(0.91)
  })

  it('on peut poser une plante sur les meubles bas, pas sur un frigo', () => {
    expect(['plan-travail', 'evier', 'taque', 'colonne', 'frigo'].map((t) => isSupport(t as (typeof kitchen)[number]))).toEqual([true, true, true, false, false])
  })
})
