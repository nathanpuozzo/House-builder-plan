import { useEffect, useRef, useState } from 'react'
import { liveQuery } from 'dexie'
import { db, type Plan } from './db'
import { statusOf } from './status'
import { useBackButton } from './backButton'
import { ConfirmHost } from './confirm'
import { resizeImage } from './images'
import { PlanViewer } from './PlanViewer'
import { useBlobUrl } from './useBlobUrl'
import { registerSW } from 'virtual:pwa-register'
import { BackupScreen } from './BackupScreen'
import { useThumb } from './model/thumb'
import { getStorageInfo, isSpaceLow, requestPersistence } from './storage'

const SUGGESTIONS = ['Rez-de-chaussée', 'Étage', 'Sous-sol', 'Jardin']
const PLAN_MAX_SIDE = 2000

type PlanWithStats = Plan & { total: number; doing: number; done: number }

/** Liste des plans avec l'avancement de leurs tâches, mise à jour automatiquement quand la base change. */
function usePlans(): PlanWithStats[] | undefined {
  const [plans, setPlans] = useState<PlanWithStats[]>()
  useEffect(() => {
    const sub = liveQuery(async () => {
      const [list, tasks, steps] = await Promise.all([
        db.plans.orderBy('createdAt').toArray(),
        db.tasks.toArray(),
        db.steps.toArray(),
      ])
      const status = new Map(tasks.map((t) => [t.id, statusOf(steps.filter((s) => s.taskId === t.id), t.doneManually)]))
      return list.map((p) => {
        const mine = tasks.filter((t) => t.planId === p.id).map((t) => status.get(t.id))
        return {
          ...p,
          total: mine.length,
          doing: mine.filter((s) => s === 'doing').length,
          done: mine.filter((s) => s === 'done').length,
        }
      })
    }).subscribe({
      next: setPlans,
      error: (e) => console.error(e),
    })
    return () => sub.unsubscribe()
  }, [])
  return plans
}

function PlanCard({ plan, onOpen }: { plan: PlanWithStats; onOpen: () => void }) {
  const thumb = useThumb(plan.id)
  const url = useBlobUrl(thumb ?? plan.image)
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`
  const summary =
    plan.total === 0
      ? 'Aucune tâche'
      : [
          plural(plan.total, 'tâche'),
          plan.doing > 0 ? `${plan.doing} en cours` : '',
          plan.done > 0 ? `${plan.done} terminée${plan.done > 1 ? 's' : ''}` : '',
        ]
          .filter(Boolean)
          .join(' · ')
  return (
    <button className="card" onClick={onOpen}>
      <img className={thumb ? 'thumb3d' : undefined} src={url} alt="" />
      <span>
        <span className="name">{plan.name}</span>
        <span className="muted small meta">{summary}</span>
      </span>
    </button>
  )
}

/** Après avoir choisi une image : on donne un nom (touches rapides) puis on enregistre. */
function NewPlan({ file, onDone }: { file: File; onDone: () => void }) {
  useBackButton(onDone)
  const [name, setName] = useState('')
  const [image, setImage] = useState<{ blob: Blob; width: number; height: number }>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const url = useBlobUrl(image?.blob)

  useEffect(() => {
    resizeImage(file, PLAN_MAX_SIDE)
      .then(setImage)
      .catch(() => setError("Cette image ne peut pas être lue. Essayez une photo ou un JPG/PNG."))
  }, [file])

  async function save() {
    if (!image || !name.trim()) return
    setSaving(true)
    await db.plans.add({
      name: name.trim(),
      image: image.blob,
      width: image.width,
      height: image.height,
      createdAt: Date.now(),
    } as Plan)
    onDone()
  }

  return (
    <>
      <h2>Nouveau plan</h2>
      {error && <p className="error">{error}</p>}
      {url ? <img className="preview" src={url} alt="Aperçu du plan" /> : !error && <p className="muted">Préparation de l'image…</p>}
      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button key={s} className={'chip' + (name === s ? ' active' : '')} onClick={() => setName(s)}>
            {s}
          </button>
        ))}
      </div>
      <input type="text" placeholder="Ou tapez un nom" value={name} onChange={(e) => setName(e.target.value)} />
      <div className="row">
        <button className="btn" onClick={onDone}>Annuler</button>
        <button className="btn primary" disabled={!image || !name.trim() || saving} onClick={save}>
          Enregistrer
        </button>
      </div>
    </>
  )
}

/**
 * Bandeaux en haut de l'écran d'accueil :
 * - nouvelle version de l'app disponible (on ne recharge jamais sans demander, pour ne rien perdre en cours de saisie)
 * - espace de stockage presque plein
 */
function useAppNotices() {
  const [updateReady, setUpdateReady] = useState(false)
  const [spaceLow, setSpaceLow] = useState(false)
  const applyUpdate = useRef<(reload?: boolean) => Promise<void>>(undefined)

  useEffect(() => {
    applyUpdate.current = registerSW({ onNeedRefresh: () => setUpdateReady(true) })
    void requestPersistence().then(() => getStorageInfo()).then((i) => i && setSpaceLow(isSpaceLow(i)))
  }, [])

  return { updateReady, spaceLow, update: () => void applyUpdate.current?.(true) }
}

export default function App() {
  const plans = usePlans()
  const fileInput = useRef<HTMLInputElement>(null)
  const [newFile, setNewFile] = useState<File>()
  const [openId, setOpenId] = useState<number>()
  const [showBackup, setShowBackup] = useState(false)
  const { updateReady, spaceLow, update } = useAppNotices()

  const openPlan = plans?.find((p) => p.id === openId)

  let content
  if (showBackup) {
    content = <BackupScreen onBack={() => setShowBackup(false)} />
  } else if (newFile) {
    content = <NewPlan file={newFile} onDone={() => setNewFile(undefined)} />
  } else if (openPlan) {
    return (
      <>
        <PlanViewer plan={openPlan} onBack={() => setOpenId(undefined)} />
        <ConfirmHost />
      </>
    )
  } else {
    content = (
      <>
        {updateReady && (
          <button className="banner" onClick={update}>
            🔄 Nouvelle version disponible : toucher pour mettre à jour
          </button>
        )}
        {spaceLow && (
          <button className="banner warn" onClick={() => setShowBackup(true)}>
            ⚠️ Il reste peu de place sur le téléphone. Toucher pour voir.
          </button>
        )}
        <h1>Mes plans</h1>
        {plans === undefined ? null : plans.length === 0 ? (
          <p className="muted">Aucun plan pour l'instant. Ajoutez la photo d'un plan pour commencer.</p>
        ) : (
          plans.map((p) => <PlanCard key={p.id} plan={p} onOpen={() => setOpenId(p.id)} />)
        )}
        <button className="btn primary" onClick={() => fileInput.current?.click()}>
          ＋ Ajouter un plan
        </button>
        <button className="btn" onClick={() => setShowBackup(true)}>💾 Sauvegarde</button>
      </>
    )
  }

  return (
    <main className="app">
      {content}
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) setNewFile(f)
          e.target.value = '' // permet de rechoisir le même fichier
        }}
      />
      <ConfirmHost />
    </main>
  )
}
