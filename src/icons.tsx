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
  cube: (
    <>
      <path d="M12 3 4 7.5v9L12 21l8-4.5v-9z" />
      <path d="M4 7.5 12 12l8-4.5M12 12v9" />
    </>
  ),
  map: (
    <>
      <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20l1-4L16 5l3 3L8 19z" />
      <path d="M14 7l3 3" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3 3 8l9 5 9-5z" />
      <path d="M3 13l9 5 9-5" />
    </>
  ),
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />,
  turnLeft: (
    <>
      <path d="M4 12a8 8 0 1 0 3-6.2L4 8" />
      <path d="M4 3v5h5" />
    </>
  ),
  turnRight: (
    <>
      <path d="M20 12a8 8 0 1 1-3-6.2L20 8" />
      <path d="M20 3v5h-5" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </>
  ),
  sparkle: (
    <>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M19 3v4M17 5h4" />
    </>
  ),
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  sliders: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.5" fill="currentColor" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      <circle cx="19" cy="12" r="1.5" fill="currentColor" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M4 18l5-5 4 4 3-3 4 4" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6 6 18" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronUp: <path d="M6 15l6-6 6 6" />,
  circle: <circle cx="12" cy="12" r="8" />,
  half: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  warning: (
    <>
      <path d="M12 3 2 20h20z" />
      <path d="M12 10v5M12 18v.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 12.5l2.5 2.5 4.5-5" />
    </>
  ),
  toolbox: (
    <>
      <rect x="3" y="8" width="18" height="12" rx="2" />
      <path d="M9 8V5h6v3M3 13h18M11 13v2h2v-2" />
    </>
  ),
  list: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="M4 6h.5M4 12h.5M4 18h.5" />
    </>
  ),
  play: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M10 9.5v5l4.5-2.5z" />
    </>
  ),
  chevronLeft: <path d="M15 6l-6 6 6 6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  wrench: <path d="M14.5 6.5a4 4 0 0 0 5 5L21 13l-8 8-3.5-3.5 8-8zM3 21l5-5" />,
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}

/** Logo de l'appli : une petite maison moderne en vue isométrique. */
export function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 100 100" aria-hidden="true">
      <polygon points="98.0,69.0 48.0,94.0 48.0,90.0 98.0,65.0" fill="#9c6f3e"/><polygon points="-2.0,69.0 48.0,94.0 48.0,90.0 -2.0,65.0" fill="#b98650"/><polygon points="48.0,40.0 98.0,65.0 48.0,90.0 -2.0,65.0" fill="#d9a566"/><polygon points="85.0,63.5 56.0,78.0 56.0,56.0 85.0,41.5" fill="#cfc7b8"/><polygon points="21.0,60.5 56.0,78.0 56.0,56.0 21.0,38.5" fill="#e6e0d2"/><polygon points="50.0,24.0 85.0,41.5 56.0,56.0 21.0,38.5" fill="#f4f1ea"/><polygon points="21.0,60.5 30.0,65.0 30.0,43.0 21.0,38.5" fill="#b98650"/><line x1="22.8" y1="61.4" x2="22.8" y2="39.4" stroke="#9c6f3e" strokeWidth="0.7"/><line x1="24.6" y1="62.3" x2="24.6" y2="40.3" stroke="#9c6f3e" strokeWidth="0.7"/><line x1="26.4" y1="63.2" x2="26.4" y2="41.2" stroke="#9c6f3e" strokeWidth="0.7"/><line x1="28.2" y1="64.1" x2="28.2" y2="42.1" stroke="#9c6f3e" strokeWidth="0.7"/><polygon points="42.0,66.0 54.0,72.0 54.0,58.0 42.0,52.0" fill="#ffe4a6"/><line x1="48.0" y1="69.0" x2="48.0" y2="55.0" stroke="#2b2f38" strokeWidth="0.9"/><polygon points="80.0,60.0 60.0,70.0 60.0,58.0 80.0,48.0" fill="#f0c877"/><line x1="70.0" y1="65.0" x2="70.0" y2="53.0" stroke="#2b2f38" strokeWidth="0.9"/><polygon points="41.0,70.5 37.0,72.5 37.0,60.5 41.0,58.5" fill="#a6713b"/><polygon points="27.0,67.5 37.0,72.5 37.0,60.5 27.0,55.5" fill="#c98a4b"/><polygon points="31.0,53.5 41.0,58.5 37.0,60.5 27.0,55.5" fill="#e2b073"/><polygon points="37.0,72.5 33.0,74.5 33.0,65.5 37.0,63.5" fill="#a6713b"/><polygon points="23.0,69.5 33.0,74.5 33.0,65.5 23.0,60.5" fill="#c98a4b"/><polygon points="27.0,58.5 37.0,63.5 33.0,65.5 23.0,60.5" fill="#e2b073"/><polygon points="33.0,74.5 29.0,76.5 29.0,70.5 33.0,68.5" fill="#a6713b"/><polygon points="19.0,71.5 29.0,76.5 29.0,70.5 19.0,65.5" fill="#c98a4b"/><polygon points="23.0,63.5 33.0,68.5 29.0,70.5 19.0,65.5" fill="#e2b073"/><polygon points="29.0,76.5 25.0,78.5 25.0,75.5 29.0,73.5" fill="#a6713b"/><polygon points="15.0,73.5 25.0,78.5 25.0,75.5 15.0,70.5" fill="#c98a4b"/><polygon points="19.0,68.5 29.0,73.5 25.0,75.5 15.0,70.5" fill="#e2b073"/><polygon points="91.0,41.5 56.0,59.0 56.0,56.0 91.0,38.5" fill="#d6cebe"/><polygon points="15.0,38.5 56.0,59.0 56.0,56.0 15.0,35.5" fill="#ece6d8"/><polygon points="50.0,18.0 91.0,38.5 56.0,56.0 15.0,35.5" fill="#fbf9f4"/><polygon points="77.0,38.5 56.0,49.0 56.0,32.0 77.0,21.5" fill="#e9c98a"/><polygon points="33.0,37.5 56.0,49.0 56.0,32.0 33.0,20.5" fill="#ffe2a0"/><polygon points="54.0,10.0 77.0,21.5 56.0,32.0 33.0,20.5" fill="#f4f1ea"/><line x1="44.5" y1="43.2" x2="44.5" y2="26.2" stroke="#2b2f38" strokeWidth="0.9"/><line x1="33.0" y1="37.5" x2="33.0" y2="20.5" stroke="#2b2f38" strokeWidth="1.1"/><line x1="77.0" y1="38.5" x2="77.0" y2="21.5" stroke="#2b2f38" strokeWidth="1.1"/><line x1="56.0" y1="49.0" x2="56.0" y2="32.0" stroke="#2b2f38" strokeWidth="1.1"/><polygon points="80.0,21.5 56.0,33.5 56.0,31.0 80.0,19.0" fill="#182a45"/><polygon points="30.0,20.5 56.0,33.5 56.0,31.0 30.0,18.0" fill="#22385a"/><polygon points="54.0,6.0 80.0,19.0 56.0,31.0 30.0,18.0" fill="#35557f"/><polygon points="12.0,37.0 6.5,61.0 17.5,61.0" fill="#3f8a4a"/><polygon points="12.0,37.0 12.0,62.9 17.5,61.0" fill="#2f6e3a"/><polygon points="81.0,45.5 75.5,69.5 86.5,69.5" fill="#3f8a4a"/><polygon points="81.0,45.5 81.0,71.4 86.5,69.5" fill="#2f6e3a"/><circle cx="31.0" cy="75.5" r="3.6" fill="#4f9a50"/><circle cx="42.0" cy="79.0" r="3.2" fill="#4f9a50"/><circle cx="54.0" cy="80.0" r="2.8" fill="#4f9a50"/>
    </svg>
  )
}
