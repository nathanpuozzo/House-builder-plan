import { useState } from 'react'

/** Champ de mesure en mètres : on tape librement, la valeur est appliquée en quittant le champ ou avec Entrée. */
export function MeterField({
  label,
  value,
  min,
  max,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  onCommit: (meters: number) => void
}) {
  const shown = String(Number(value.toFixed(2)))
  const [text, setText] = useState(shown)
  const [lastShown, setLastShown] = useState(shown)
  if (shown !== lastShown) {
    // la valeur a changé de l'extérieur (annuler, autre objet) : on remet le texte à jour
    setLastShown(shown)
    setText(shown)
  }

  function apply() {
    const v = parseFloat(text.replace(',', '.'))
    if (Number.isFinite(v) && v >= min && v <= max && Math.abs(v - value) > 1e-9) onCommit(v)
    else setText(shown)
  }

  return (
    <label>
      {label}
      <input
        type="text"
        inputMode="decimal"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  )
}
