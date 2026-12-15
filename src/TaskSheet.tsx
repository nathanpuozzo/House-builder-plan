import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { liveQuery } from 'dexie'
import { db, deleteTask, type Photo, type Step, type Task } from './db'
import { resizeImage } from './images'
import { useBackButton } from './backButton'
import { confirmDialog } from './confirmDialog'
import { GuideSection } from './GuideSection'
import { PhotoSection, type PhotoRow } from './PhotoSection'
import { Icon } from './icons'
import { nextStep, STATUS_LABEL, statusOf } from './status'

const STATUS_GLYPH = { todo: 'circle', doing: 'half', done: 'check' } as const

const SUGGESTIONS = ['Peinture', 'Électricité', 'Plomberie', 'Menuiserie', 'Jardin', 'Réparation']

export type Draft =
  | { kind: 'new'; planId: number; x: number; y: number }
  | { kind: 'edit'; task: Task }

/** Une étape telle qu'affichée : en mode "nouvelle tâche" elle n'est pas encore en base. */
interface Row {
  key: number
  text: string
  done: boolean
}

function StepList({
  rows, onToggle, onAdd, onRemove,
}: {
  rows: Row[]
  onToggle: (key: number) => void
  onAdd: (text: string) => void
  onRemove: (key: number) => void
}) {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const next = nextStep(rows)
  const doneCount = rows.filter((r) => r.done).length
  // Replié : seulement la prochaine étape. Déplié (ou aucune étape) : toute la liste et la saisie.
  const expanded = open || rows.length === 0
  const shown = expanded ? rows : next ? [next] : []

  function add() {
    const t = text.trim()
    if (!t) return
    onAdd(t)
    setText('')
  }

  return (
    <section className="steps">
      <div className="steps-head">
        <h3>Étapes</h3>
        {rows.length > 0 && (
          <span className="steps-count">
            {doneCount} sur {rows.length}
          </span>
        )}
      </div>
      {rows.length > 0 && (
        <span className="progress" role="img" aria-label={`${doneCount} étapes faites sur ${rows.length}`}>
          <span className="seg done" style={{ flexGrow: doneCount }} />
          <span className="seg todo" style={{ flexGrow: rows.length - doneCount }} />
        </span>
      )}
      {rows.length === 0 && (
        <p className="muted small">Ajoutez vos étapes une par une. Cochez-les au fur et à mesure.</p>
      )}
      {!expanded && !next && (
        <p className="muted small">
          <Icon name="check" /> Toutes les étapes sont terminées
        </p>
      )}
      {shown.map((r) => (
        <div key={r.key} className={'step' + (r.done ? ' done' : '')}>
          <button
            className="check"
            role="checkbox"
            aria-checked={r.done}
            aria-label={r.text}
            onClick={() => onToggle(r.key)}
          >
            {r.done && <Icon name="check" />}
          </button>
          <span className="step-text">{r.text}</span>
          <button
            className="step-x"
            aria-label={`Supprimer l'étape ${r.text}`}
            onClick={async () => (await confirmDialog(`Supprimer l'étape « ${r.text} » ?`)) && onRemove(r.key)}
          >
            <Icon name="x" />
          </button>
        </div>
      ))}
      {rows.length > 0 && (
        <button className="link-toggle" onClick={() => setOpen(!open)}>
          <Icon name={open ? 'chevronUp' : 'chevronDown'} />
          {open ? 'Réduire' : `Toutes les étapes (${rows.length})`}
        </button>
      )}
      {expanded && (
      <div className="add-step">
        <input
          type="text"
          placeholder="Nouvelle étape"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn primary icon" disabled={!text.trim()} onClick={add} aria-label="Ajouter l'étape">
          <Icon name="plus" />
        </button>
      </div>
      )}
    </section>
  )
}

/** Fiche en bas de l'écran : créer ou modifier une tâche, avec ses étapes. */
export function TaskSheet({
  draft, onClose, onMove,
}: {
  draft: Draft
  onClose: () => void
  /** Lance le déplacement de l'épingle (tâche existante seulement) */
  onMove?: (task: Task) => void
}) {
  useBackButton(onClose)
  const existing = draft.kind === 'edit' ? draft.task : undefined
  const [title, setTitle] = useState(existing?.title ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [manualDone, setManualDone] = useState(existing?.doneManually ?? false)
  const [typeOpen, setTypeOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const descRef = useRef<HTMLTextAreaElement>(null)
  // la description s'agrandit pour montrer tout son texte
  useLayoutEffect(() => {
    const el = descRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [description])

  // Étapes locales (nouvelle tâche) ou lues dans la base (tâche existante, enregistrées tout de suite)
  const [local, setLocal] = useState<Row[]>([])
  const [stored, setStored] = useState<Step[]>([])
  const [localPhotos, setLocalPhotos] = useState<PhotoRow[]>([])
  const [storedPhotos, setStoredPhotos] = useState<Photo[]>([])
  useEffect(() => {
    if (!existing) return
    const steps = liveQuery(() => db.steps.where('taskId').equals(existing.id).sortBy('id')).subscribe(setStored)
    const photos = liveQuery(() => db.photos.where('taskId').equals(existing.id).sortBy('id')).subscribe(setStoredPhotos)
    return () => {
      steps.unsubscribe()
      photos.unsubscribe()
    }
  }, [existing])

  const photos: PhotoRow[] = existing
    ? storedPhotos.map((p) => ({ key: p.id, image: p.image, thumb: p.thumb, createdAt: p.createdAt }))
    : localPhotos

  async function addPhotos(files: File[]) {
    for (const file of files) {
      const [image, thumb] = await Promise.all([resizeImage(file, 1600, 0.8), resizeImage(file, 300, 0.7)])
      if (existing) {
        await db.photos.add({ taskId: existing.id, image: image.blob, thumb: thumb.blob, createdAt: Date.now() } as Photo)
      } else {
        setLocalPhotos((l) => [...l, { key: Date.now() + l.length, image: image.blob, thumb: thumb.blob }])
      }
    }
  }

  function removePhoto(key: number) {
    if (existing) void db.photos.delete(key)
    else setLocalPhotos((l) => l.filter((p) => p.key !== key))
  }

  const rows: Row[] = existing ? stored.map((s) => ({ key: s.id, text: s.text, done: s.done })) : local
  const status = statusOf(rows, manualDone)

  /** Case « terminée » d'une tâche sans étape : enregistrée tout de suite pour une tâche existante. */
  function toggleManualDone() {
    const next = !manualDone
    setManualDone(next)
    if (existing) void db.tasks.update(existing.id, { doneManually: next })
  }

  function toggle(key: number) {
    if (existing) {
      const s = stored.find((x) => x.id === key)
      if (s) void db.steps.update(key, { done: !s.done })
    } else {
      setLocal((l) => l.map((r) => (r.key === key ? { ...r, done: !r.done } : r)))
    }
  }

  function addStep(text: string) {
    if (existing) void db.steps.add({ taskId: existing.id, text, done: false } as Step)
    else setLocal((l) => [...l, { key: Date.now() + l.length, text, done: false }])
  }

  function removeStep(key: number) {
    if (existing) void db.steps.delete(key)
    else setLocal((l) => l.filter((r) => r.key !== key))
  }

  async function save() {
    const t = title.trim()
    if (!t) return
    if (draft.kind === 'edit') {
      await db.tasks.update(draft.task.id, { title: t, description: description.trim() })
    } else {
      const taskId = await db.tasks.add({
        planId: draft.planId,
        x: draft.x,
        y: draft.y,
        title: t,
        description: description.trim(),
        doneManually: manualDone,
        createdAt: Date.now(),
      } as Task)
      await db.steps.bulkAdd(local.map((r) => ({ taskId, text: r.text, done: r.done }) as Step))
      await db.photos.bulkAdd(
        localPhotos.map((p) => ({ taskId, image: p.image, thumb: p.thumb, createdAt: Date.now() }) as Photo),
      )
    }
    onClose()
  }

  /** Enregistre le titre et la description en cours de saisie, puis passe au choix du nouvel emplacement. */
  async function move() {
    if (draft.kind !== 'edit') return
    const t = title.trim()
    if (t) await db.tasks.update(draft.task.id, { title: t, description: description.trim() })
    onMove?.({ ...draft.task, title: t || draft.task.title, description: description.trim(), doneManually: manualDone })
  }

  async function remove() {
    if (draft.kind === 'edit' && (await confirmDialog(`Supprimer la tâche « ${draft.task.title} » avec ses étapes et photos ?`))) {
      await deleteTask(draft.task.id)
      onClose()
    }
  }

  return (
    <div className="sheet">
      <div className="sheet-head">
        <h2>{draft.kind === 'new' ? 'Nouvelle tâche' : 'Tâche'}</h2>
        <span className={'badge ' + status}>
          <Icon name={STATUS_GLYPH[status]} /> {STATUS_LABEL[status]}
        </span>
        {draft.kind === 'edit' && (
          <button className={'quiet-btn' + (moreOpen ? ' on' : '')} aria-label="Plus d'actions" aria-pressed={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
            <Icon name="more" />
          </button>
        )}
      </div>
      {moreOpen && draft.kind === 'edit' && (
        <div className="sheet-more">
          {onMove && (
            <button className="quiet-btn" onClick={move}>
              <Icon name="pin" /> Déplacer l'épingle
            </button>
          )}
          <button className="quiet-btn danger" onClick={remove}>
            <Icon name="trash" /> Supprimer la tâche
          </button>
        </div>
      )}
      {typeOpen && (
        <div className="chips">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              className={'chip' + (title === s ? ' active' : '')}
              onClick={() => {
                setTitle(s)
                setTypeOpen(false)
              }}
            >
              {s}
            </button>
          ))}
        </div>
      )}
      <input type="text" placeholder="Titre (ex. Repeindre le mur)" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea
        placeholder="Description du travail (facultatif)"
        ref={descRef}
        rows={1}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <button className="link-toggle" onClick={() => setTypeOpen(!typeOpen)}>
        <Icon name={typeOpen ? 'chevronUp' : 'chevronDown'} />
        {SUGGESTIONS.includes(title) ? title : 'Type de travail'}
      </button>
      <StepList rows={rows} onToggle={toggle} onAdd={addStep} onRemove={removeStep} />
      {rows.length === 0 && (
        <div className={'step finish' + (manualDone ? ' done' : '')}>
          <button
            className="check"
            role="checkbox"
            aria-checked={manualDone}
            aria-label="Tâche terminée"
            onClick={toggleManualDone}
          >
            {manualDone && <Icon name="check" />}
          </button>
          <span className="step-text">{manualDone ? 'Tâche terminée' : 'Marquer la tâche comme terminée'}</span>
        </div>
      )}
      <PhotoSection photos={photos} onAdd={addPhotos} onRemove={removePhoto} />
      {existing ? (
        <GuideSection taskId={existing.id} title={title} description={description} />
      ) : (
        <p className="muted small">
          <Icon name="sparkle" /> Enregistre la tâche pour créer un guide IA.
        </p>
      )}
      <div className="sheet-actions">
        <button className="btn" onClick={onClose}>{draft.kind === 'new' ? 'Annuler' : 'Fermer'}</button>
        <button className="btn primary" disabled={!title.trim()} onClick={save}>Enregistrer</button>
      </div>
    </div>
  )
}
