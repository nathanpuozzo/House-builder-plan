import { useState } from 'react'
import { db, type Task } from './db'

const SUGGESTIONS = ['Peinture', 'Électricité', 'Plomberie', 'Menuiserie', 'Jardin', 'Réparation']

export type Draft =
  | { kind: 'new'; planId: number; x: number; y: number }
  | { kind: 'edit'; task: Task }

/** Fiche en bas de l'écran : créer ou modifier une tâche. */
export function TaskSheet({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const existing = draft.kind === 'edit' ? draft.task : undefined
  const [title, setTitle] = useState(existing?.title ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')

  async function save() {
    const t = title.trim()
    if (!t) return
    if (draft.kind === 'edit') {
      await db.tasks.update(draft.task.id, { title: t, description: description.trim() })
    } else {
      await db.tasks.add({
        planId: draft.planId,
        x: draft.x,
        y: draft.y,
        title: t,
        description: description.trim(),
        createdAt: Date.now(),
      } as Task)
    }
    onClose()
  }

  async function remove() {
    if (draft.kind === 'edit' && window.confirm(`Supprimer la tâche « ${draft.task.title} » ?`)) {
      await db.tasks.delete(draft.task.id)
      onClose()
    }
  }

  return (
    <div className="sheet">
      <h2>{draft.kind === 'new' ? 'Nouvelle tâche' : 'Tâche'}</h2>
      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button key={s} className={'chip' + (title === s ? ' active' : '')} onClick={() => setTitle(s)}>
            {s}
          </button>
        ))}
      </div>
      <input type="text" placeholder="Titre (ex. Repeindre le mur)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea
        placeholder="Description du travail (facultatif)"
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="row">
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn primary" disabled={!title.trim()} onClick={save}>Enregistrer</button>
      </div>
      {draft.kind === 'edit' && (
        <button className="btn danger" onClick={remove}>Supprimer cette tâche</button>
      )}
    </div>
  )
}
