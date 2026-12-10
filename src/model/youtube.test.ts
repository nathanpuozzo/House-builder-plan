import { describe, expect, it } from 'vitest'
import { YoutubeError, findVideos, formatViews, freshVideos } from './youtube'

const V1 = 'aaaaaaaaaa1'
const V2 = 'aaaaaaaaaa2'
const V3 = 'aaaaaaaaaa3'
const VIEWS: Record<string, string> = { [V1]: '10', [V2]: '500', [V3]: '20' }

/** Faux YouTube : `results` donne les identifiants trouvés pour chaque recherche. */
function fake(results: Record<string, string[]>) {
  const calls: { url: string; headers: Record<string, string> }[] = []
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    calls.push({ url: String(input), headers: init?.headers as Record<string, string> })
    if (url.pathname.endsWith('/search')) {
      const ids = results[url.searchParams.get('q')!] ?? []
      return Response.json({ items: ids.map((videoId) => ({ id: { videoId } })) })
    }
    const ids = url.searchParams.get('id')!.split(',')
    return Response.json({
      items: ids.map((id) => ({ id, snippet: { title: 'T ' + id, channelTitle: 'C' }, statistics: { viewCount: VIEWS[id] } })),
    })
  }) as typeof fetch
  return { fetcher, calls }
}

describe('findVideos', () => {
  it('prend la plus vue de chaque recherche, sans doublon, triées par vues', async () => {
    const { fetcher } = fake({ a: [V1, V2], b: [V2, V3] })
    const videos = await findVideos(['a', 'b'], 'CLE', fetcher)
    expect(videos.map((v) => v.id)).toEqual([V2, V3])
    expect(videos[0]).toEqual({ id: V2, title: 'T ' + V2, channel: 'C', views: 500 })
  })
  it('envoie la clé en en-tête, jamais dans l’adresse', async () => {
    const { fetcher, calls } = fake({ a: [V1] })
    await findVideos(['a'], 'CLE-SECRETE', fetcher)
    for (const c of calls) {
      expect(c.url).not.toContain('CLE-SECRETE')
      expect(c.headers['X-goog-api-key']).toBe('CLE-SECRETE')
    }
  })
  it('fait 5 recherches au plus', async () => {
    const { fetcher, calls } = fake({})
    await findVideos(['a', 'b', 'c', 'd', 'e', 'f'], 'CLE', fetcher)
    expect(calls).toHaveLength(5)
  })
  it('ignore un identifiant invalide ; sans résultat, ne demande pas les détails', async () => {
    const { fetcher, calls } = fake({ a: ['x" onload'] })
    expect(await findVideos(['a'], 'CLE', fetcher)).toEqual([])
    expect(calls).toHaveLength(1)
  })
  it.each([
    [400, 'badRequest', 'cle'],
    [403, 'forbidden', 'cle'],
    [403, 'quotaExceeded', 'quota'],
    [429, '', 'quota'],
    [500, '', 'reseau'],
  ])('statut %i %s → %s', async (status, reason, kind) => {
    const fetcher = (async () => Response.json({ error: { errors: [{ reason }] } }, { status })) as typeof fetch
    await expect(findVideos(['a'], 'CLE', fetcher)).rejects.toMatchObject({ kind })
  })
  it('pas de connexion → reseau', async () => {
    const fetcher = (async () => { throw new TypeError('offline') }) as typeof fetch
    const error = await findVideos(['a'], 'CLE', fetcher).catch((e) => e)
    expect(error).toBeInstanceOf(YoutubeError)
    expect(error.kind).toBe('reseau')
  })
})

describe('formatViews', () => {
  it.each([
    [950, '950 vues'],
    [12400, '12 k vues'],
    [1230000, '1,2 M vues'],
  ])('%i → %s', (n, text) => {
    expect(formatViews(n)).toBe(text)
  })
})

describe('freshVideos', () => {
  const day = 24 * 3600 * 1000
  const videos = [{ id: V1, title: 't', channel: 'c', views: 1 }]
  it('garde les vidéos 30 jours', () => {
    expect(freshVideos(videos, 0, 29 * day)).toBe(videos)
    expect(freshVideos(videos, 0, 31 * day)).toBeUndefined()
    expect(freshVideos(undefined, undefined, 0)).toBeUndefined()
  })
})
