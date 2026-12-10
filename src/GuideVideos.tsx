import { useState } from 'react'
import { db } from './db'
import { youtubeSearchUrl, type Guide } from './model/guide'
import { findVideos, formatViews, freshVideos, thumbUrl, watchUrl, YoutubeError } from './model/youtube'
import { youtubeKey } from './model/youtubeKey'
import { YoutubePanel } from './YoutubePanel'

/** Rubrique « Vidéos » : vraies vidéos avec une clé YouTube, sinon des liens de recherche. */
export function GuideVideos({ taskId, guide }: { taskId: number; guide: Guide }) {
  const [key, setKey] = useState(() => youtubeKey.load())
  const [panel, setPanel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [now] = useState(() => Date.now())
  const videos = freshVideos(guide.videos, guide.videosAt, now)

  async function search() {
    if (!key) return
    setBusy(true)
    setError('')
    try {
      const found = await findVideos(guide.videoSearches, key)
      await db.transaction('rw', db.tasks, async () => {
        const current = (await db.tasks.get(taskId))?.guide
        // le guide a pu être refait ou supprimé pendant la recherche
        if (current?.createdAt !== guide.createdAt) return
        await db.tasks.update(taskId, { guide: { ...current, videos: found, videosAt: Date.now() } })
      })
    } catch (e) {
      setError(e instanceof YoutubeError ? e.message : new YoutubeError('reseau').message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {videos && videos.length === 0 && <p>Aucune vidéo trouvée.</p>}
      {videos && videos.length > 0 && (
        <div className="videos">
          {videos.map((v) => (
            <a key={v.id} className="video" href={watchUrl(v.id)} target="_blank" rel="noreferrer">
              <img src={thumbUrl(v.id)} alt="" loading="lazy" />
              <span>
                <strong>{v.title}</strong>
                <span className="muted small">{v.channel} · {formatViews(v.views)}</span>
              </span>
            </a>
          ))}
        </div>
      )}
      {key && (
        <button className={'btn' + (videos ? '' : ' primary')} disabled={busy} onClick={search}>
          {busy ? 'Recherche…' : videos ? 'Actualiser' : 'Trouver les vidéos'}
        </button>
      )}
      {error && <p className="error small">{error}</p>}
      {!videos?.length && (
        <ul>
          {guide.videoSearches.map((q) => (
            <li key={q}>
              <a href={youtubeSearchUrl(q)} target="_blank" rel="noreferrer">Chercher « {q} »</a>
            </li>
          ))}
        </ul>
      )}
      <button className="link-toggle small" onClick={() => setPanel(!panel)}>
        {key ? 'Clé YouTube' : 'Ajouter une clé YouTube pour voir les vidéos ici'}
      </button>
      {panel && (
        <YoutubePanel
          onClose={() => {
            setPanel(false)
            setKey(youtubeKey.load())
            setError('')
          }}
        />
      )}
    </>
  )
}
