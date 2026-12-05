import { useEffect, useRef } from 'react'

/**
 * Bouton « retour » du téléphone (ou geste retour d'Android) : au lieu de quitter l'app,
 * il ferme l'écran ou la fenêtre ouverte en dernier.
 *
 * Chaque écran/fenêtre qui s'ouvre ajoute une entrée à l'historique du navigateur ;
 * quand on appuie sur retour, seule la plus récente est fermée.
 */
interface Entry {
  popped: boolean
  call: () => void
}

const stack: Entry[] = []
let skipNext = 0

window.addEventListener('popstate', () => {
  if (skipNext > 0) {
    skipNext--
    return // retour déclenché par l'app elle-même (bouton « ← Retour » de l'écran)
  }
  stack[stack.length - 1]?.call()
})

export function useBackButton(onBack: () => void) {
  const latest = useRef(onBack)
  useEffect(() => {
    latest.current = onBack
  })

  useEffect(() => {
    history.pushState({ overlay: true }, '')
    const entry: Entry = {
      popped: false,
      call: () => {
        entry.popped = true
        latest.current()
      },
    }
    stack.push(entry)
    return () => {
      stack.splice(stack.indexOf(entry), 1)
      if (!entry.popped) {
        // fermé avec un bouton de l'app : on retire l'entrée d'historique ajoutée à l'ouverture
        skipNext++
        history.back()
      }
    }
  }, [])
}
