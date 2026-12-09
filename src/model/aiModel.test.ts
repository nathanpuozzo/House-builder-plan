import { describe, expect, it } from 'vitest'
import { AI_PROMPT, AI_SCHEMA, modelFromAi, type AiResponse } from './aiModel'

const base: AiResponse = { widthMeters: 12, walls: [], rooms: [], openings: [], objects: [] }
const wall = (x1: number, y1: number, x2: number, y2: number, kind = 'mur') => ({ x1, y1, x2, y2, kind })

describe('modelFromAi', () => {
  it('convertit murs, pièces, ouvertures et objets avec des ids depuis 1', () => {
    const m = modelFromAi(
      {
        ...base,
        walls: [wall(10, 10, 60, 10), wall(60, 10, 60, 50, 'cloison')],
        rooms: [{ name: 'Salon', type: 'salon', points: [{ x: 10, y: 10 }, { x: 60, y: 10 }, { x: 60, y: 50 }] }],
        openings: [{ wall: 0, t: 0.5, width: 0.9, kind: 'porte' }],
        objects: [{ type: 'canape', x: 30, y: 30, rotation: 0, w: 2, d: 0.9 }],
      },
      {},
    )
    expect(m.walls.map((w) => w.id)).toEqual([1, 2])
    expect(m.walls[1].kind).toBe('cloison')
    expect(m.rooms[0].id).toBe(3)
    expect(m.openings?.[0]).toMatchObject({ wallId: 1, kind: 'porte', t: 0.5 })
    expect(m.objects[0].type).toBe('canape')
    const ids = [...m.walls, ...m.rooms, ...(m.openings ?? []), ...m.objects].map((x) => x.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(m.nextId).toBe(Math.max(...ids) + 1)
    expect(m.wallHeightMeters).toBe(2.5)
  })

  it('borne les coordonnées dans 0–100', () => {
    const m = modelFromAi({ ...base, walls: [wall(-5, 10, 120, 10)] }, {})
    expect(m.walls[0].x1).toBe(0)
    expect(m.walls[0].x2).toBe(100)
  })

  it('fusionne les extrémités proches (< 1 %)', () => {
    const m = modelFromAi({ ...base, walls: [wall(10, 10, 60, 10), wall(60.5, 10.3, 60, 50)] }, {})
    expect(m.walls[1].x1).toBe(m.walls[0].x2)
    expect(m.walls[1].y1).toBe(m.walls[0].y2)
  })

  it('ne fusionne pas des extrémités éloignées', () => {
    const m = modelFromAi({ ...base, walls: [wall(10, 10, 60, 10), wall(62, 10, 60, 50)] }, {})
    expect(m.walls[1].x1).toBe(62)
  })

  it('retire les murs plus courts que 0,5 %', () => {
    const m = modelFromAi({ ...base, walls: [wall(10, 10, 10.2, 10.1), wall(10, 10, 60, 10)] }, {})
    expect(m.walls).toHaveLength(1)
  })

  it('retire les pièces de moins de 3 coins et passe un type inconnu en « autre »', () => {
    const m = modelFromAi(
      {
        ...base,
        rooms: [
          { name: 'Trop court', type: 'salon', points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] },
          { name: 'Atelier', type: 'garage', points: [{ x: 1, y: 1 }, { x: 50, y: 1 }, { x: 50, y: 50 }] },
        ],
      },
      {},
    )
    expect(m.rooms).toHaveLength(1)
    expect(m.rooms[0].type).toBe('autre')
    expect(m.rooms[0].name).toBe('Atelier')
  })

  it('retire une ouverture dont l’indice de mur est invalide ou dont le mur a été retiré', () => {
    const m = modelFromAi(
      {
        ...base,
        walls: [wall(10, 10, 10.2, 10.1), wall(10, 10, 60, 10)],
        openings: [
          { wall: 0, t: 0.5, width: 0.9, kind: 'porte' }, // mur retiré
          { wall: 7, t: 0.5, width: 0.9, kind: 'porte' }, // indice invalide
          { wall: 1, t: 0.5, width: 0.9, kind: 'fenetre' },
        ],
      },
      {},
    )
    expect(m.openings).toHaveLength(1)
    expect(m.openings?.[0].kind).toBe('fenetre')
    expect(m.openings?.[0].wallId).toBe(m.walls[0].id)
  })

  it('retire un objet de type inconnu et normalise la rotation', () => {
    const m = modelFromAi(
      {
        ...base,
        objects: [
          { type: 'piano', x: 10, y: 10, rotation: 0, w: 1, d: 1 },
          { type: 'lit', x: 20, y: 20, rotation: -90, w: 1.6, d: 2 },
          { type: 'lit', x: 30, y: 30, rotation: 450, w: 1.6, d: 2 },
        ],
      },
      {},
    )
    expect(m.objects.map((o) => o.rotation)).toEqual([270, 90])
  })

  it('borne les tailles des objets et des ouvertures', () => {
    const m = modelFromAi(
      {
        ...base,
        walls: [wall(10, 10, 60, 10)],
        openings: [{ wall: 0, t: 2, width: 40, kind: 'baie' }],
        objects: [{ type: 'table', x: 5, y: 5, rotation: 0, w: 50, d: 0 }],
      },
      {},
    )
    expect(m.objects[0].size?.w).toBe(8)
    expect(m.objects[0].size?.d).toBe(0.2)
    expect(m.openings?.[0].t).toBe(1)
    expect(m.openings?.[0].width).toBeLessThanOrEqual(5)
  })

  it('la largeur imposée l’emporte, sinon celle de l’IA bornée 4–40', () => {
    expect(modelFromAi({ ...base, widthMeters: 30 }, { widthMeters: 12 }).widthMeters).toBe(12)
    expect(modelFromAi({ ...base, widthMeters: 55 }, {}).widthMeters).toBe(40)
    expect(modelFromAi({ ...base, widthMeters: 1 }, {}).widthMeters).toBe(4)
    expect(modelFromAi({ ...base, widthMeters: Number.NaN }, {}).widthMeters).toBe(12)
  })
})

describe('AI_SCHEMA et AI_PROMPT', () => {
  it('le schéma est fermé et complet', () => {
    expect(AI_SCHEMA.additionalProperties).toBe(false)
    expect(AI_SCHEMA.required).toEqual(['widthMeters', 'walls', 'rooms', 'openings', 'objects'])
  })
  it('la consigne est en français et parle de pourcentages', () => {
    expect(AI_PROMPT).toContain('%')
    expect(AI_PROMPT).toMatch(/mur/i)
  })
})
