import { useState } from 'react'
import { maskKey } from './model/aiKey'
import { youtubeKey } from './model/youtubeKey'

/** Panneau pour renseigner sa clé YouTube (gardée sur cet appareil uniquement). */
export function YoutubePanel({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState(() => youtubeKey.load())
  const [draft, setDraft] = useState('')

  return (
    <div className="ai-panel" role="dialog" aria-label="Clé YouTube">
      <p className="editor-label">Créer une clé YouTube (gratuit) :</p>
      <ol className="ai-steps">
        <li>Va sur console.cloud.google.com avec ton compte Google et crée un projet.</li>
        <li>Menu « API et services » → « Bibliothèque » → « YouTube Data API v3 » → « Activer ».</li>
        <li>« Identifiants » → « Créer des identifiants » → « Clé API ».</li>
        <li>Restreins la clé : site web https://nathanpuozzo.github.io/* et API « YouTube Data API v3 ».</li>
        <li>Copie la clé et colle-la ci-dessous.</li>
      </ol>
      <p className="editor-hint">La clé reste sur ce téléphone : elle n’est pas dans les sauvegardes et n’est envoyée qu’à Google.</p>
      {current && <p className="editor-label">Clé actuelle : {maskKey(current)}</p>}
      <input type="password" autoComplete="off" value={draft} placeholder="AIza…" onChange={(e) => setDraft(e.target.value)} />
      <div className="chips">
        <button
          className="btn primary"
          disabled={!draft.trim()}
          onClick={() => {
            youtubeKey.save(draft)
            onClose()
          }}
        >
          Enregistrer
        </button>
        <button
          className="btn"
          disabled={!current}
          onClick={() => {
            youtubeKey.clear()
            setCurrent(undefined)
          }}
        >
          Effacer la clé
        </button>
        <button className="btn" onClick={onClose}>Fermer</button>
      </div>
    </div>
  )
}
