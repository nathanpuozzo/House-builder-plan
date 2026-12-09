/** Nom d'un meuble sur le plan 2D : seulement s'il est touché, ou quand on a assez zoomé pour que ça ne se chevauche plus. */
export function showObjectLabel({ selected, zoom }: { selected: boolean; zoom: number }): boolean {
  return selected || zoom >= 2
}
