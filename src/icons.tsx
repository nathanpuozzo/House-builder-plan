/** Petites icônes maison : même trait (2 px, bouts arrondis), couleur du texte. */
const PATHS = {
  save: (
    <>
      <path d="M5 3h11l3 3v15H5z" />
      <path d="M8 3v5h7V3" />
      <path d="M8 21v-6h8v6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: (
    <>
      <path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.5 4.5L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  warning: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 10v5M12 18v.5" />
    </>
  ),
} as const

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}

/** Logo de l'appli : la maison blanche sur tuile orange (comme l'icône installée sur le téléphone). */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#d97706" />
      <path d="M24 10 7 24h5v14h24V24h5z" fill="#fff" />
      <rect x="21" y="28" width="6" height="10" fill="#d97706" />
    </svg>
  )
}
