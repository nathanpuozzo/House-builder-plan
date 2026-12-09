import { describe, expect, it } from 'vitest'
import { AI_ERROR_MESSAGES, AiError, kindOfError, parseAiText, type AiErrorKind } from './aiCall'

const KINDS: AiErrorKind[] = ['reseau', 'cle', 'credit', 'trop', 'refus', 'illisible', 'arret']

describe('messages d’erreur', () => {
  it('chaque type d’erreur a un message non vide', () => {
    for (const k of KINDS) expect(AI_ERROR_MESSAGES[k].length).toBeGreaterThan(5)
  })
})

describe('parseAiText', () => {
  it('lit un JSON valide', () => {
    const r = parseAiText('{"widthMeters":12,"walls":[],"rooms":[],"openings":[],"objects":[]}')
    expect(r.widthMeters).toBe(12)
  })
  it('texte invalide → AiError illisible', () => {
    expect(() => parseAiText('désolé, je ne peux pas')).toThrow(AiError)
    try {
      parseAiText('pas du json')
    } catch (e) {
      expect((e as AiError).kind).toBe('illisible')
    }
  })
  it('JSON sans la bonne forme → illisible', () => {
    expect(() => parseAiText('{"walls":"oups"}')).toThrow(AiError)
  })
})

describe('kindOfError', () => {
  it('une AiError garde son type', () => {
    expect(kindOfError(new AiError('refus'))).toBe('refus')
  })
  it('une erreur inconnue → reseau', () => {
    expect(kindOfError(new Error('bof'))).toBe('reseau')
  })
})
