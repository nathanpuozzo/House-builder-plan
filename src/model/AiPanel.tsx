import { useState } from 'react'
import { clearAiKey, loadAiKey, maskKey, saveAiKey } from './aiKey'

/** Panneau pour renseigner sa clé Anthropic (gardée sur cet appareil uniquement). */
export function AiPanel({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState<string | undefined>(() => loadAiKey())
  const [draft, setDraft] = useState('')

  function save() {
    saveAiKey(draft)
    setCurrent(loadAiKey())
    setDraft('')
  }

  function erase() {
    clearAiKey()
    setCurrent(undefined)
  }

  return (
    <div className="ai-panel" role="dialog" aria-label="Clé de l’IA">
      <p className="editor-label">Pour utiliser l’IA, il te faut ta propre clé Anthropic :</p>
      <ol className="ai-steps">
        <li>Crée un compte sur console.anthropic.com.</li>
        <li>Ajoute un peu de crédit (quelques euros suffisent).</li>
        <li>Crée une clé, copie-la et colle-la ci-dessous.</li>
        <li>Dans les réglages du compte, fixe une limite de dépense mensuelle.</li>
      </ol>
      <p className="editor-hint">La clé reste sur ce téléphone : elle n’est ni dans les sauvegardes, ni envoyée ailleurs qu’à Anthropic.</p>
      {current && <p className="editor-label">Clé actuelle : {maskKey(current)}</p>}
      <input
        type="password"
        autoComplete="off"
        value={draft}
        placeholder="sk-ant-…"
        onChange={(e) => setDraft(e.target.value)}
      />
      <div className="chips">
        <button className="btn primary" disabled={!draft.trim()} onClick={save}>Enregistrer</button>
        <button className="btn" disabled={!current} onClick={erase}>Effacer la clé</button>
        <button className="btn" onClick={onClose}>Fermer</button>
      </div>
    </div>
  )
}
