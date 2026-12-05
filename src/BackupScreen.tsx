import { useEffect, useRef, useState } from 'react'
import { useBackButton } from './backButton'
import { confirmDialog } from './confirmDialog'
import { backupFileName, exportBackup, importBackup } from './backup'
import { formatBytes, getStorageInfo, isSpaceLow, type StorageInfo } from './storage'

export function BackupScreen({ onBack }: { onBack: () => void }) {
  useBackButton(onBack)
  const fileInput = useRef<HTMLInputElement>(null)
  const [info, setInfo] = useState<StorageInfo>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()

  useEffect(() => {
    void getStorageInfo().then(setInfo)
  }, [busy])

  async function save() {
    setBusy(true)
    setMessage(undefined)
    try {
      const blob = await exportBackup()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = backupFileName()
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      setMessage({ text: `Sauvegarde créée (${formatBytes(blob.size)}). Cherchez le fichier dans vos Téléchargements.` })
    } catch {
      setMessage({ text: "La sauvegarde a échoué. Réessayez.", error: true })
    } finally {
      setBusy(false)
    }
  }

  async function restore(file: File) {
    const ok = await confirmDialog(
      'Restaurer cette sauvegarde ?\n\nTOUTES les données actuelles (plans, tâches, photos) seront remplacées par celles du fichier.',
      'Restaurer',
    )
    if (!ok) return
    setBusy(true)
    setMessage(undefined)
    try {
      const s = await importBackup(file)
      setMessage({ text: `Restauré : ${s.plans} plan(s), ${s.tasks} tâche(s), ${s.photos} photo(s).` })
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'La restauration a échoué.', error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="btn" onClick={onBack}>← Retour</button>
      <h1>Sauvegarde</h1>
      <p className="muted">
        Vos données sont uniquement dans ce téléphone. Faites une sauvegarde de temps en temps (et avant de changer de
        téléphone ou de désinstaller l'app).
      </p>

      <button className="btn primary" disabled={busy} onClick={save}>💾 Créer une sauvegarde</button>
      <button className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>📂 Restaurer une sauvegarde</button>
      {busy && <p className="muted">Un instant…</p>}
      {message && <p className={message.error ? 'error' : 'ok'}>{message.text}</p>}

      <h2>Espace</h2>
      {info ? (
        <>
          <p>
            {formatBytes(info.usage)} utilisés sur {formatBytes(info.quota)} disponibles.
          </p>
          {isSpaceLow(info) && <p className="error">Il reste peu de place. Faites une sauvegarde, puis supprimez des photos.</p>}
          <p className={info.persisted ? 'ok' : 'muted'}>
            {info.persisted
              ? '✓ Données protégées : Chrome ne les effacera pas tout seul.'
              : "Données non protégées : Chrome pourrait les effacer si le téléphone manque de place. Installez l'app sur l'écran d'accueil et faites des sauvegardes."}
          </p>
        </>
      ) : (
        <p className="muted">Information indisponible sur ce navigateur.</p>
      )}

      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void restore(f)
        }}
      />
    </>
  )
}
