import { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { liveQuery } from 'dexie'
import { db, type Step, type Task } from './db'
import { useBackButton } from './backButton'
import { confirmDialog } from './confirmDialog'
import { GuideVideos } from './GuideVideos'
import { AiPanel } from './model/AiPanel'
import { AiError, kindOfError } from './model/aiCall'
import { loadAiKey } from './model/aiKey'
import { stepsToAdd, type Guide } from './model/guide'
import { askAiForGuide, guideErrorMessage } from './model/guideCall'
import { guideRun, startGuideRun, stopGuideRun, subscribeGuideRuns } from './model/guideRuns'
import { roomOfPoint } from './model/rooms'

/** Rubrique à dérouler, fermée au départ. */
function Fold({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <details className="fold">
      <summary>
        {title}
        {count !== undefined && <span className="muted"> ({count})</span>}
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

function Bullets({ items, ordered }: { items: string[]; ordered?: boolean }) {
  const Tag = ordered ? 'ol' : 'ul'
  return (
    <Tag>
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </Tag>
  )
}

function GuideFolds({ taskId, guide, onAddSteps }: { taskId: number; guide: Guide; onAddSteps: () => void }) {
  const assumptions = guide.assumptions ?? []
  const checks = guide.checks ?? []
  return (
    <>
      <Fold title="🔍 Analyse de l’IA">
        <p>{guide.summary}</p>
        {assumptions.length > 0 && (
          <>
            <h4>Hypothèses</h4>
            <Bullets items={assumptions} />
          </>
        )}
      </Fold>
      {checks.length > 0 && (
        <Fold title="✅ À vérifier avant de commencer" count={checks.length}>
          <Bullets items={checks} />
        </Fold>
      )}
      {guide.materials.length + guide.tools.length > 0 && (
        <Fold title="🧰 Matériel et outils" count={guide.materials.length + guide.tools.length}>
          {guide.materials.length > 0 && (
            <>
              <h4>Matériel</h4>
              <ul>
                {guide.materials.map((m, i) => (
                  <li key={i}>
                    <strong>{m.name}</strong>
                    {m.quantity && ` : ${m.quantity}`}
                    {m.note && <span className="muted small"> ({m.note})</span>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {guide.tools.length > 0 && (
            <>
              <h4>Outils</h4>
              <Bullets items={guide.tools} />
            </>
          )}
        </Fold>
      )}
      {guide.steps.length > 0 && (
        <Fold title="📋 Étapes" count={guide.steps.length}>
          <Bullets items={guide.steps} ordered />
          <button className="btn primary" disabled={guide.stepsAdded} onClick={onAddSteps}>
            {guide.stepsAdded ? '✓ Étapes ajoutées' : 'Ajouter ces étapes à ma liste'}
          </button>
        </Fold>
      )}
      {(guide.warnings.length > 0 || guide.proAdvice) && (
        <Fold title="⚠️ Précautions et quand appeler un pro">
          {guide.warnings.length > 0 && <Bullets items={guide.warnings} />}
          {guide.proAdvice && (
            <>
              <h4>Quand appeler un pro</h4>
              <p>{guide.proAdvice}</p>
            </>
          )}
        </Fold>
      )}
      {guide.videoSearches.length > 0 && (
        <Fold title="🎬 Vidéos">
          <GuideVideos taskId={taskId} guide={guide} />
        </Fold>
      )}
    </>
  )
}

/** Page du guide IA d'une tâche : création, lecture par rubriques, copie des étapes. */
export function GuidePage({
  taskId, title, description, onClose,
}: {
  taskId: number
  title: string
  description: string
  onClose: () => void
}) {
  useBackButton(onClose)
  const { busy, error } = useSyncExternalStore(subscribeGuideRuns, () => guideRun(taskId))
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
    await db.transaction('rw', db.tasks, db.steps, async () => {
      const current = (await db.tasks.get(taskId))?.guide
      if (!current) return
      const existing = await db.steps.where('taskId').equals(taskId).toArray()
      const texts = stepsToAdd(current.steps, existing.map((s) => s.text))
      await db.steps.bulkAdd(texts.map((text) => ({ taskId, text, done: false }) as Step))
      await db.tasks.update(taskId, { guide: { ...current, stepsAdded: true } })
    })
  }

  async function remove() {
    if (await confirmDialog('Supprimer le guide ?')) await db.tasks.update(taskId, { guide: undefined })
  }

  return createPortal(
    <div className="guide-page">
      <div className="viewer-bar">
        <button className="btn" onClick={onClose}>← Retour</button>
        <strong className="viewer-title">🛠 {title.trim() || 'Guide IA'}</strong>
      </div>
      <div className="guide-scroll">
        <div className="guide">
          {guide && <GuideFolds key={guide.createdAt} taskId={taskId} guide={guide} onAddSteps={addSteps} />}
          {busy ? (
            <>
              <p>L’IA prépare ton guide… Tu peux revenir à la tâche, mais garde l’appli ouverte.</p>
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
        </div>
      </div>
    </div>,
    document.body,
  )
}
