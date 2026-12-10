import type { Video } from './guide'

const API = 'https://www.googleapis.com/youtube/v3/'
const MAX_SEARCHES = 5
const FRESH_MS = 30 * 24 * 3600 * 1000
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

export type YoutubeErrorKind = 'cle' | 'quota' | 'reseau'

const MESSAGES: Record<YoutubeErrorKind, string> = {
  cle: 'YouTube refuse la clé. Vérifie-la dans « Clé YouTube » (API « YouTube Data API v3 » activée, restrictions).',
  quota: 'Limite de recherches YouTube du jour atteinte. Réessaie demain.',
  reseau: 'Pas de connexion à YouTube. Vérifie ta connexion internet et réessaie.',
}

export class YoutubeError extends Error {
  readonly kind: YoutubeErrorKind
  constructor(kind: YoutubeErrorKind) {
    super(MESSAGES[kind])
    this.kind = kind
  }
}

interface ApiItem {
  id?: string | { videoId?: string }
  snippet?: { title?: string; channelTitle?: string }
  statistics?: { viewCount?: string }
}

async function get(path: string, params: Record<string, string>, key: string, fetcher: typeof fetch): Promise<ApiItem[]> {
  let response: Response
  try {
    // la clé voyage en en-tête : elle n'apparaît dans aucune adresse
    response = await fetcher(API + path + '?' + new URLSearchParams(params), { headers: { 'X-goog-api-key': key } })
  } catch {
    throw new YoutubeError('reseau')
  }
  const body = await response.json().catch(() => undefined)
  if (response.ok && Array.isArray(body?.items)) return body.items
  const reason = String(body?.error?.errors?.[0]?.reason ?? '')
  if (response.status === 429 || /quota|rateLimit/i.test(reason)) throw new YoutubeError('quota')
  if ([400, 401, 403].includes(response.status)) throw new YoutubeError('cle')
  throw new YoutubeError('reseau')
}

/** Pour chaque recherche, la vidéo la plus vue parmi les 5 plus pertinentes ; liste triée par vues. */
export async function findVideos(queries: string[], key: string, fetcher: typeof fetch = fetch.bind(globalThis)): Promise<Video[]> {
  const found = await Promise.all(
    queries.slice(0, MAX_SEARCHES).map(async (q) => {
      const items = await get(
        'search',
        { part: 'snippet', type: 'video', maxResults: '5', relevanceLanguage: 'fr', safeSearch: 'moderate', q },
        key,
        fetcher,
      )
      return items.flatMap((i) => (typeof i.id === 'object' && VIDEO_ID.test(i.id.videoId ?? '') ? [i.id.videoId!] : []))
    }),
  )
  const ids = [...new Set(found.flat())]
  if (ids.length === 0) return []

  const details = await get('videos', { part: 'snippet,statistics', id: ids.join(',') }, key, fetcher)
  const byId = new Map<string, Video>(
    details.flatMap((i) =>
      typeof i.id === 'string' && VIDEO_ID.test(i.id)
        ? [[i.id, { id: i.id, title: i.snippet?.title ?? '', channel: i.snippet?.channelTitle ?? '', views: Number(i.statistics?.viewCount) || 0 }]]
        : [],
    ),
  )

  const chosen: Video[] = []
  for (const results of found) {
    const best = results
      .flatMap((id) => byId.get(id) ?? [])
      .filter((v) => !chosen.includes(v))
      .sort((a, b) => b.views - a.views)[0]
    if (best) chosen.push(best)
  }
  return chosen.sort((a, b) => b.views - a.views)
}

export function watchUrl(id: string): string {
  return 'https://www.youtube.com/watch?v=' + encodeURIComponent(id)
}

export function thumbUrl(id: string): string {
  return `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`
}

export function formatViews(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',').replace(',0', '')} M vues`
  if (n >= 1_000) return `${Math.round(n / 1_000)} k vues`
  return `${n} vues`
}

/** Les vidéos enregistrées ne sont gardées que 30 jours. */
export function freshVideos(videos: Video[] | undefined, at: number | undefined, now: number): Video[] | undefined {
  return videos && at !== undefined && now - at <= FRESH_MS ? videos : undefined
}
