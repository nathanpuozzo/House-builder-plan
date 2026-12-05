import { useEffect, useState } from 'react'
import { useBackButton } from './backButton'
import { host, type ConfirmRequest } from './confirmDialog'

function Dialog({ request, answer }: { request: ConfirmRequest; answer: (ok: boolean) => void }) {
  useBackButton(() => answer(false))
  return (
    <div className="dialog-backdrop" role="alertdialog" aria-modal="true">
      <div className="dialog">
        <p className="dialog-message">{request.message}</p>
        <div className="row">
          <button className="btn" onClick={() => answer(false)}>Annuler</button>
          <button className="btn danger" onClick={() => answer(true)}>{request.okLabel}</button>
        </div>
      </div>
    </div>
  )
}

/** À placer une seule fois dans l'app : affiche les confirmations demandées par confirmDialog(). */
export function ConfirmHost() {
  const [request, setRequest] = useState<ConfirmRequest>()

  useEffect(() => {
    host.show = setRequest
    return () => {
      host.show = undefined
    }
  }, [])

  if (!request) return null
  return (
    <Dialog
      request={request}
      answer={(ok) => {
        request.resolve(ok)
        setRequest(undefined)
      }}
    />
  )
}
