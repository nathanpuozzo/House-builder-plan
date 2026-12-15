import { Icon } from './icons'

/** Barre de boutons − / Recentrer / ＋ (zoom au doigt aussi possible en pinçant). `floating` : petits boutons posés sur le plan. */
export function ZoomBar({
  zoomBy, recenter, floating,
}: {
  zoomBy: (factor: number) => void
  recenter: () => void
  floating?: boolean
}) {
  if (floating) {
    return (
      <div className="zoom-float">
        <button className="round-btn" onClick={() => zoomBy(1.5)} aria-label="Zoomer">
          <Icon name="plus" />
        </button>
        <button className="round-btn" onClick={() => zoomBy(1 / 1.5)} aria-label="Dézoomer">
          <Icon name="minus" />
        </button>
        <button className="round-btn" onClick={recenter} aria-label="Recentrer">
          <Icon name="target" />
        </button>
      </div>
    )
  }
  return (
    <div className="viewer-bar">
      <button className="btn icon" onClick={() => zoomBy(1 / 1.5)} aria-label="Dézoomer">−</button>
      <button className="btn" onClick={recenter}>Recentrer</button>
      <button className="btn icon" onClick={() => zoomBy(1.5)} aria-label="Zoomer">＋</button>
    </div>
  )
}
