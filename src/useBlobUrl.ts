import { useEffect, useState } from 'react'

/**
 * Adresse temporaire d'une image stockée dans la base.
 * Créée à l'affichage, libérée quand on n'en a plus besoin
 * (créer et libérer au même endroit évite les images "cassées").
 */
export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const u = URL.createObjectURL(blob)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation avec une ressource du navigateur
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url
}
