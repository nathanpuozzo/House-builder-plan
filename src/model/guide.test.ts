import { describe, expect, it } from 'vitest'
import { AiError } from './aiCall'
import { GUIDE_SCHEMA, buildGuidePrompt, parseGuideText, stepsToAdd, youtubeSearchUrl } from './guide'

const OK = {
  summary: 'Pose d’un bâti',
  materials: [{ name: 'Chevilles à bascule', quantity: '6', note: 'briques creuses' }],
  tools: ['Perceuse'],
  steps: ['Mesurer', 'Fixer'],
  warnings: ['Vérifie les câbles'],
  proAdvice: 'Mur porteur : appelle un pro.',
  videoSearches: ['poser bâti de porte brique creuse'],
  assumptions: ['Cloison non porteuse'],
  checks: ['Câbles'],
}

describe('buildGuidePrompt', () => {
  const input = { title: 'Poser un bâti', description: 'entre SdB et buanderie', room: 'Salle de bain', context: 'briques creuses' }
  it('reprend titre, description, pièce et contexte', () => {
    const p = buildGuidePrompt(input, 1)
    for (const s of ['Poser un bâti', 'entre SdB et buanderie', 'Salle de bain', 'briques creuses']) expect(p).toContain(s)
  })
  it('sans photo, le dit à l’IA', () => {
    expect(buildGuidePrompt(input, 0)).toContain('Aucune photo')
  })
})

describe('parseGuideText', () => {
  it('lit une réponse valide et ajoute contexte et date', () => {
    const g = parseGuideText(JSON.stringify(OK), 'briques', 42)
    expect(g.createdAt).toBe(42)
    expect(g.context).toBe('briques')
    expect(g.materials[0].name).toBe('Chevilles à bascule')
  })
  it.each(['', '{"summary":"x"', 'null', '{"summary":"x","steps":"non"}'])('rejette %j', (t) => {
    expect(() => parseGuideText(t, '', 0)).toThrow(AiError)
  })
  it('rejette un matériel sans nom', () => {
    expect(() => parseGuideText(JSON.stringify({ ...OK, materials: [{ quantity: '1' }] }), '', 0)).toThrow(AiError)
  })
  it('ignore les requêtes vides ou en forme d’URL, et en garde 5 au plus', () => {
    const videoSearches = ['', '  ', 'https://youtu.be/abc', 'www.youtube.com/x', 'a', 'b', 'c', 'd', 'e', 'f']
    expect(parseGuideText(JSON.stringify({ ...OK, videoSearches }), '', 0).videoSearches).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
})

describe('youtubeSearchUrl', () => {
  it('encode la requête', () => {
    expect(youtubeSearchUrl('bâti & porte')).toBe('https://www.youtube.com/results?search_query=b%C3%A2ti%20%26%20porte')
  })
})

describe('stepsToAdd', () => {
  it('saute les étapes déjà présentes et les doublons', () => {
    expect(stepsToAdd(['Mesurer', 'Fixer', 'fixer ', ''], [' mesurer'])).toEqual(['Fixer'])
  })
})

describe('analyse courte', () => {
  it('lit les hypothèses et les vérifications', () => {
    const g = parseGuideText(JSON.stringify(OK), '', 0)
    expect(g.assumptions).toEqual(['Cloison non porteuse'])
    expect(g.checks).toEqual(['Câbles'])
  })
  it('demande un résumé court', () => {
    expect(buildGuidePrompt({ title: 't', description: '', context: '' }, 0)).toContain('2 ou 3 phrases')
    expect(GUIDE_SCHEMA.required).toEqual(expect.arrayContaining(['assumptions', 'checks']))
  })
})
