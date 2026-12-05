import { describe, expect, it } from 'vitest'
import { addObject, objectAt, objectBoxes, OBJECT_SPECS, removeObject, rotateObject } from './objects'
import { emptyModel, type ModelObject } from './types'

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

  it('une TV est une seule boîte, centrée sur le point', () => {
    const boxes = objectBoxes(obj('tv'), plan, model)
    expect(boxes).toHaveLength(1)
    expect(boxes[0].cx).toBeCloseTo(5)
    expect(boxes[0].cz).toBeCloseTo(2.5)
    expect(boxes[0].sx).toBeCloseTo(OBJECT_SPECS.tv.w)
  })

  it('un canapé = assise + dossier', () => {
    expect(objectBoxes(obj('canape'), plan, model)).toHaveLength(2)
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
