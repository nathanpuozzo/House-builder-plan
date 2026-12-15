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
import { Icon, type IconName } from './icons'

/** Rubrique à dérouler : icône, titre, nombre d'éléments et chevron. */
function Fold({
  icon, title, count, open, children,
}: { icon: IconName; title: string; count?: number; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="fold" open={open}>
      <summary>
        <span className="fold-icon"><Icon name={icon} /></span>
        <span className="fold-title">{title}</span>
        {count !== undefined && <span className="fold-count">{count}</span>}
        <span className="fold-chevron"><Icon name="chevronDown" /></span>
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

function GuideFolds({
  taskId, guide, existing, onAddSteps,
}: { taskId: number; guide: Guide; existing: string[]; onAddSteps: () => void }) {
  const assumptions = guide.assumptions ?? []
  const checks = guide.checks ?? []
  const missing = stepsToAdd(guide.steps, existing).length
  const have = new Set(existing.map((t) => t.trim().toLowerCase()))
  return (
    <>
      <Fold icon="search" title="Analyse">
        <p>{guide.summary}</p>
        {assumptions.length > 0 && (
          <>
            <h4>Hypothèses</h4>
            <Bullets items={assumptions} />
          </>
        )}
      </Fold>
      {checks.length > 0 && (
        <Fold icon="checkCircle" title="À vérifier" count={checks.length}>
          <Bullets items={checks} />
        </Fold>
      )}
      {guide.materials.length + guide.tools.length > 0 && (
        <Fold icon="toolbox" title="Matériel et outils" count={guide.materials.length + guide.tools.length} open>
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
        <Fold icon="list" title="Étapes" count={guide.steps.length} open>
          <ol className="guide-steps">
            {guide.steps.map((step, i) => {
              const inTask = have.has(step.trim().toLowerCase())
              return (
                <li key={i} className={inTask ? 'in-task' : undefined}>
                  {step}
                  {inTask && <span className="in-task-tag"><Icon name="check" /> dans la tâche</span>}
                </li>
              )
            })}
          </ol>
          <button className="btn primary" disabled={missing === 0} onClick={onAddSteps}>
            {missing === 0
              ? 'Toutes les étapes sont dans la tâche'
              : missing === guide.steps.length
                ? 'Ajouter ces étapes à ma liste'
                : `Ajouter les ${missing} étapes manquantes`}
          </button>
        </Fold>
      )}
      {(guide.warnings.length > 0 || guide.proAdvice) && (
        <Fold icon="warning" title="Précautions">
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
        <Fold icon="play" title="Vidéos">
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
  const [existing, setExisting] = useState<string[]>([])
  const [redo, setRedo] = useState<boolean>()

  useEffect(() => {
    const t = liveQuery(() => db.tasks.get(taskId)).subscribe(setTask)
    const p = liveQuery(() => db.photos.where('taskId').equals(taskId).count()).subscribe(setPhotoCount)
    const e = liveQuery(async () => (await db.steps.where('taskId').equals(taskId).toArray()).map((x) => x.text)).subscribe(setExisting)
    return () => {
      t.unsubscribe()
      p.unsubscribe()
      e.unsubscribe()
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

  // le formulaire est ouvert d'office s'il n'y a pas encore de guide, et sur grand écran
  const wide = window.matchMedia('(min-width: 900px) and (pointer: fine)').matches
  const formOpen = redo ?? (!guide || wide)

  const form = busy ? (
    <div className="guide-make">
      <p>L’IA prépare ton guide… Tu peux revenir à la tâche, mais garde l’appli ouverte.</p>
      <button className="btn" onClick={() => stopGuideRun(taskId)}>Arrêter</button>
    </div>
  ) : (
    <div className="guide-make">
      {!guide && <p className="guide-intro">L’IA prépare pour cette tâche le matériel, les étapes, les précautions et des vidéos.</p>}
      <label className="guide-label" htmlFor="guide-context">Contexte pour l’IA</label>
      <textarea
        id="guide-context"
        rows={2}
        placeholder="Ex. mur en briques creuses"
        value={context}
        onChange={(e) => setTyped(e.target.value)}
      />
      {photoCount > 0 && (
        <label className="legend-row">
          <input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} />
          Joindre les photos (2 max)
        </label>
      )}
      <button className={'btn' + (guide ? '' : ' primary')} disabled={!title.trim()} onClick={create}>
        {guide ? 'Refaire le guide' : 'Créer le guide'}
      </button>
      <p className="muted small">Quelques centimes par guide.</p>
    </div>
  )

  return createPortal(
    <div className="guide-page">
      <div className="viewer-bar">
        <button className="quiet-btn" onClick={onClose}>
          <Icon name="back" /> Retour
        </button>
        <strong className="viewer-title">{title.trim() || 'Guide IA'}</strong>
        {guide && !busy && (
          <button className="quiet-btn danger" onClick={remove} aria-label="Supprimer le guide">
            <Icon name="trash" />
          </button>
        )}
      </div>
      <div className="guide-scroll">
        <div className={'guide' + (guide ? '' : ' solo')}>
          {guide && (
            <div className="guide-main">
              <GuideFolds key={guide.createdAt} taskId={taskId} guide={guide} existing={existing} onAddSteps={addSteps} />
            </div>
          )}
          <aside className="guide-side">
            {guide && !busy ? (
              <details className="fold" open={formOpen} onToggle={(e) => setRedo((e.currentTarget as HTMLDetailsElement).open)}>
                <summary>
                  <span className="fold-icon"><Icon name="refresh" /></span>
                  <span className="fold-title">Refaire le guide</span>
                  <span className="fold-chevron"><Icon name="chevronDown" /></span>
                </summary>
                <div className="fold-body">{form}</div>
              </details>
            ) : (
              form
            )}
            {error && <p className="error small">{error}</p>}
            <button className="link-toggle small" onClick={() => setKeyPanel(!keyPanel)}>Clé IA</button>
            {keyPanel && <AiPanel onClose={() => setKeyPanel(false)} />}
          </aside>
        </div>
      </div>
    </div>,
    document.body,
  )
}
