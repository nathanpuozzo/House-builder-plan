import { useEffect, useMemo, useRef, useState } from 'react'
import { liveQuery } from 'dexie'
import { db, type Plan } from './db'
import { resizeImage } from './images'

const SUGGESTIONS = ['Rez-de-chaussée', 'Étage', 'Sous-sol', 'Jardin']
const PLAN_MAX_SIDE = 2000

/** Liste des plans, mise à jour automatiquement quand la base change. */
function usePlans(): Plan[] | undefined {
  const [plans, setPlans] = useState<Plan[]>()
  useEffect(() => {
    const sub = liveQuery(() => db.plans.orderBy('createdAt').toArray()).subscribe({
      next: setPlans,
      error: (e) => console.error(e),
    })
    return () => sub.unsubscribe()
  }, [])
  return plans
}

/** Adresse temporaire d'une image stockée, libérée quand on n'en a plus besoin. */
function useBlobUrl(blob: Blob | undefined): string | undefined {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  return url
}

function PlanCard({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  const url = useBlobUrl(plan.image)
  return (
    <button className="card" onClick={onOpen}>
      <img src={url} alt="" />
      <span className="name">{plan.name}</span>
    </button>
  )
}

/** Après avoir choisi une image : on donne un nom (touches rapides) puis on enregistre. */
function NewPlan({ file, onDone }: { file: File; onDone: () => void }) {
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

/** Affichage simple du plan (le zoom viendra à l'étape 3). */
function PlanView({ plan, onBack }: { plan: Plan; onBack: () => void }) {
  const url = useBlobUrl(plan.image)
  async function remove() {
    if (window.confirm(`Supprimer le plan « ${plan.name} » ?`)) {
      await db.plans.delete(plan.id)
      onBack()
    }
  }
  return (
    <>
      <button className="btn" onClick={onBack}>← Retour</button>
      <h2>{plan.name}</h2>
      <img className="fullimg" src={url} alt={plan.name} />
      <button className="btn danger" onClick={remove}>Supprimer ce plan</button>
    </>
  )
}

export default function App() {
  const plans = usePlans()
  const fileInput = useRef<HTMLInputElement>(null)
  const [newFile, setNewFile] = useState<File>()
  const [openId, setOpenId] = useState<number>()

  const openPlan = plans?.find((p) => p.id === openId)

  let content
  if (newFile) {
    content = <NewPlan file={newFile} onDone={() => setNewFile(undefined)} />
  } else if (openPlan) {
    content = <PlanView plan={openPlan} onBack={() => setOpenId(undefined)} />
  } else {
    content = (
      <>
        <h1>Mes plans</h1>
        {plans === undefined ? null : plans.length === 0 ? (
          <p className="muted">Aucun plan pour l'instant. Ajoutez la photo d'un plan pour commencer.</p>
        ) : (
          plans.map((p) => <PlanCard key={p.id} plan={p} onOpen={() => setOpenId(p.id)} />)
        )}
        <button className="btn primary" onClick={() => fileInput.current?.click()}>
          ＋ Ajouter un plan
        </button>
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
    </main>
  )
}
