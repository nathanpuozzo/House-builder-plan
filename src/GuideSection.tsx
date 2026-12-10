import { useEffect, useState, useSyncExternalStore } from 'react'
import { liveQuery } from 'dexie'
import { db, type Step, type Task } from './db'
import { confirmDialog } from './confirmDialog'
import { AiPanel } from './model/AiPanel'
import { AiError, kindOfError } from './model/aiCall'
import { loadAiKey } from './model/aiKey'
import { stepsToAdd, youtubeSearchUrl, type Guide } from './model/guide'
import { askAiForGuide, guideErrorMessage } from './model/guideCall'
import { guideRun, startGuideRun, stopGuideRun, subscribeGuideRuns } from './model/guideRuns'
import { roomOfPoint } from './model/rooms'

function List({ title, items, ordered }: { title: string; items: React.ReactNode[]; ordered?: boolean }) {
  if (items.length === 0) return null
  const Tag = ordered ? 'ol' : 'ul'
  return (
    <>
      <h4>{title}</h4>
      <Tag>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </Tag>
    </>
  )
}

function GuideText({ guide }: { guide: Guide }) {
  return (
    <>
      <p>{guide.summary}</p>
      <List
        title="Matériel"
        items={guide.materials.map((m) => (
          <span key={m.name}>
            <strong>{m.name}</strong>
            {m.quantity && ` : ${m.quantity}`}
            {m.note && <span className="muted small"> ({m.note})</span>}
          </span>
        ))}
      />
      <List title="Outils" items={guide.tools} />
      <List title="Étapes" items={guide.steps} ordered />
      <List title="Précautions" items={guide.warnings} />
      {guide.proAdvice && (
        <>
          <h4>Quand appeler un pro</h4>
          <p>{guide.proAdvice}</p>
        </>
      )}
      <List
        title="Vidéos à chercher"
        items={guide.videoSearches.map((q) => (
          <a key={q} href={youtubeSearchUrl(q)} target="_blank" rel="noreferrer">▶ {q}</a>
        ))}
      />
    </>
  )
}

/** Guide IA d'une tâche déjà enregistrée : création, lecture, copie des étapes. */
export function GuideSection({ taskId, title, description }: { taskId: number; title: string; description: string }) {
  const { busy, error } = useSyncExternalStore(subscribeGuideRuns, () => guideRun(taskId))
  // dépliée d'office si un appel est en cours ou a échoué pendant que la fiche était fermée
  const [open, setOpen] = useState(() => busy || error !== '')
  const [task, setTask] = useState<Task>()
  const [photoCount, setPhotoCount] = useState(0)
  const [typed, setTyped] = useState<string>()
  const [withPhotos, setWithPhotos] = useState(true)
  const [keyPanel, setKeyPanel] = useState(false)

  useEffect(() => {
    const t = liveQuery(() => db.tasks.get(taskId)).subscribe(setTask)
    const p = liveQuery(() => db.photos.where('taskId').equals(taskId).count()).subscribe(setPhotoCount)
    return () => {
      t.unsubscribe()
      p.unsubscribe()
    }
  }, [taskId])

  const guide = task?.guide
  const context = typed ?? guide?.context ?? ''

  async function create() {
    const key = loadAiKey()
    if (!key) {
      setKeyPanel(true)
      return
    }
    if (guide && !(await confirmDialog('Remplacer le guide actuel ? (nouvel appel payant)', 'Refaire'))) return
    void startGuideRun(
      taskId,
      async (signal) => {
        // le titre et la description saisis sont enregistrés : le guide parle bien de la même tâche
        await db.tasks.update(taskId, { title: title.trim(), description: description.trim() })
        const current = await db.tasks.get(taskId)
        if (!current) return
        const plan = await db.plans.get(current.planId)
        const photos = withPhotos ? await db.photos.where('taskId').equals(taskId).sortBy('id') : []
        const created = await askAiForGuide(
          {
            title: current.title,
            description: current.description,
            room: roomOfPoint(current, plan?.model?.rooms ?? [])?.name,
            context: context.trim(),
          },
          photos.slice(-2).map((p) => p.image),
          key,
          signal,
        )
        if (signal.aborted) throw new AiError('arret')
        await db.tasks.update(taskId, { guide: created })
      },
      (e) => guideErrorMessage(kindOfError(e)),
    )
  }

  async function addSteps() {
    if (!guide) return
    await db.transaction('rw', db.tasks, db.steps, async () => {
      const existing = await db.steps.where('taskId').equals(taskId).toArray()
      const texts = stepsToAdd(guide.steps, existing.map((s) => s.text))
      await db.steps.bulkAdd(texts.map((text) => ({ taskId, text, done: false }) as Step))
      await db.tasks.update(taskId, { guide: { ...guide, stepsAdded: true } })
    })
  }

  async function remove() {
    if (await confirmDialog('Supprimer le guide ?')) await db.tasks.update(taskId, { guide: undefined })
  }

  return (
    <section className="guide">
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        🛠 Guide IA {busy ? '⏳' : guide ? '✓' : ''} {open ? '▴' : '▾'}
      </button>
      {open && (
        <>
          {guide && (
            <>
              <GuideText guide={guide} />
              {guide.steps.length > 0 && (
                <button className="btn primary" disabled={guide.stepsAdded} onClick={addSteps}>
                  {guide.stepsAdded ? '✓ Étapes ajoutées' : 'Ajouter ces étapes à ma liste'}
                </button>
              )}
            </>
          )}
          {busy ? (
            <>
              <p>L’IA prépare ton guide… Tu peux fermer la fiche, mais garde l’appli ouverte.</p>
              <button className="btn" onClick={() => stopGuideRun(taskId)}>Arrêter</button>
            </>
          ) : (
            <>
              <textarea
                rows={2}
                placeholder="Contexte (ex. mur en briques creuses)"
                aria-label="Contexte pour l’IA"
                value={context}
                onChange={(e) => setTyped(e.target.value)}
              />
              {photoCount > 0 && (
                <label className="legend-row">
                  <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
                  Joindre les photos (2 max)
                </label>
              )}
              <p className="muted small">Quelques centimes par guide.</p>
              <button className={'btn' + (guide ? '' : ' primary')} disabled={!title.trim()} onClick={create}>
                {guide ? 'Refaire le guide' : 'Créer le guide'}
              </button>
              {guide && <button className="btn danger" onClick={remove}>Supprimer le guide</button>}
            </>
          )}
          {error && <p className="error small">{error}</p>}
          <button className="link-toggle small" onClick={() => setKeyPanel(!keyPanel)}>Clé IA</button>
          {keyPanel && <AiPanel onClose={() => setKeyPanel(false)} />}
        </>
      )}
    </section>
  )
}
