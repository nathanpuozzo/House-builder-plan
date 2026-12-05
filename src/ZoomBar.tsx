/** Barre de boutons − / Recentrer / ＋ (zoom au doigt aussi possible en pinçant). */
export function ZoomBar({
  zoomBy, recenter,
}: {
  zoomBy: (factor: number) => void
  recenter: () => void
}) {
  return (
    <div className="viewer-bar">
      <button className="btn icon" onClick={() => zoomBy(1 / 1.5)} aria-label="Dézoomer">−</button>
      <button className="btn" onClick={recenter}>Recentrer</button>
      <button className="btn icon" onClick={() => zoomBy(1.5)} aria-label="Zoomer">＋</button>
    </div>
  )
}
