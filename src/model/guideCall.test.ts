import { describe, expect, it } from 'vitest'
import { buildGuideRequest, guideErrorMessage } from './guideCall'

const input = { title: 'Poser un bâti', description: '', context: '' }

describe('buildGuideRequest', () => {
  it('place les photos (2 au plus) avant le texte', () => {
    const r = buildGuideRequest(input, ['A', 'B', 'C'])
    expect(r.model).toBe('claude-sonnet-5-5')
    // en cas de refus, un autre modèle prend le relais côté Anthropic
    expect(r.fallbacks).toBe('default')
    expect(r.betas).toEqual(['server-side-fallback-2026-07-01'])
    expect(r.messages[0].content.map((c) => c.type)).toEqual(['image', 'image', 'text'])
    expect(r.output_config.format.type).toBe('json_schema')
  })
  it('sans photo : texte seul', () => {
    expect(buildGuideRequest(input, []).messages[0].content.map((c) => c.type)).toEqual(['text'])
  })
})

describe('guideErrorMessage', () => {
  it('ne parle jamais de la maquette', () => {
    for (const k of ['reseau', 'cle', 'credit', 'trop', 'refus', 'illisible', 'arret'] as const) {
      expect(guideErrorMessage(k)).not.toMatch(/maquette|trace/i)
    }
  })
})
