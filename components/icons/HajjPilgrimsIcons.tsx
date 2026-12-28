'use client'

import React from 'react'

export interface PilgrimIconProps {
  size?: number
  className?: string
  strokeWidth?: number
}

const svgProps = (size: number, className?: string, strokeWidth = 1.58) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
  'aria-hidden': true,
})

/** Sélection multiple sobre (deux cadres superposés + coche) */
export function MultiSelectIcon({ size = 17, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <rect x="4" y="4" width="12.5" height="12.5" rx="3" fill="currentColor" fillOpacity="0.09" />
      <path d="M7.6 10.3 L9.6 12.3 L13.4 8.3" />
      <path d="M8.5 20 H17 C18.7 20 20 18.7 20 17 V8.5" opacity="0.65" />
    </svg>
  )
}

/** Exportation / téléchargement architectural (flèche vers plateau) */
export function ExportTrayIcon({ size = 17, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M12 4 V14.5" />
      <path d="M8.5 11.2 L12 14.8 L15.5 11.2" />
      <path d="M4.5 16.5 V18 C4.5 19.1 5.4 20 6.5 20 H17.5 C18.6 20 19.5 19.1 19.5 18 V16.5" />
    </svg>
  )
}

/** Loupe architecturale fine */
export function SearchLensIcon({ size = 17, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <circle cx="10.8" cy="10.8" r="6.4" fill="currentColor" fillOpacity="0.06" />
      <path d="M15.6 15.6 L20 20" />
    </svg>
  )
}

/** Filtres fins (3 curseurs géométriques) */
export function FilterLinesIcon({ size = 17, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M4 7 H11 M15 7 H20" />
      <circle cx="13" cy="7" r="2" fill="currentColor" fillOpacity="0.14" />
      <path d="M4 17 H8 M12 17 H20" />
      <circle cx="10" cy="17" r="2" fill="currentColor" fillOpacity="0.14" />
      <path d="M4 12 H15 M19 12 H20" />
      <circle cx="17" cy="12" r="2" fill="currentColor" fillOpacity="0.14" />
    </svg>
  )
}

/** KPI Total encaissé — coffre / portefeuille architectural duotone */
export function TreasuryVaultIcon({ size = 18, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <rect x="3.5" y="6" width="17" height="12.5" rx="3" fill="currentColor" fillOpacity="0.09" />
      <path d="M3.5 10 H20.5" opacity="0.5" />
      <path d="M15 14 H17.5" strokeWidth="1.9" />
      <path d="M7.5 6 V4.5 C7.5 3.8 8.1 3.3 8.8 3.3 H15.2 C15.9 3.3 16.5 3.8 16.5 4.5 V6" />
    </svg>
  )
}

/** KPI Reste à payer — sablier / solde en attente */
export function BalanceDueIcon({ size = 18, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <circle cx="12" cy="12" r="8.2" fill="currentColor" fillOpacity="0.08" />
      <path d="M12 7.8 V12.4 L14.8 14.2" />
    </svg>
  )
}

/** KPI Paiements complets — sceau de validation géométrique */
export function SealVerifiedIcon({ size = 18, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path
        d="M12 3.4 L18.8 6.4 V12 C18.8 16.2 15.9 19.3 12 20.6 C8.1 19.3 5.2 16.2 5.2 12 V6.4 Z"
        fill="currentColor"
        fillOpacity="0.1"
      />
      <path d="M9.1 12.1 L11.1 14.1 L15.2 9.8" />
    </svg>
  )
}

/** KPI Plateforme Gouv — coupole officielle */
export function GovDomeIcon({ size = 18, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M4.5 19.5 H19.5" />
      <path d="M6.2 19.5 V12.2 H17.8 V19.5" fill="currentColor" fillOpacity="0.08" />
      <path d="M10.2 19.5 V15.2 H13.8 V19.5" />
      <path d="M6.8 12.2 C6.8 8.6 9.1 6.4 12 5.4 C14.9 6.4 17.2 8.6 17.2 12.2" />
      <path d="M12 3.4 V5.4" />
    </svg>
  )
}

/** Document PDF fin */
export function DocPdfIcon({ size = 16, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M7 3.5 H13.5 L18 8 V19 C18 19.8 17.3 20.5 16.5 20.5 H7 C6.2 20.5 5.5 19.8 5.5 19 V5 C5.5 4.2 6.2 3.5 7 3.5 Z" fill="currentColor" fillOpacity="0.08" />
      <path d="M13.5 3.5 V8 H18" />
      <path d="M8.8 12.5 H14.8 M8.8 15.8 H12.6" />
    </svg>
  )
}

/** Tableur Excel fin */
export function DocExcelIcon({ size = 16, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <rect x="4.5" y="4" width="15" height="16" rx="2.5" fill="currentColor" fillOpacity="0.08" />
      <path d="M4.5 9.5 H19.5 M4.5 14.5 H19.5 M10.5 9.5 V20" />
    </svg>
  )
}

/** Archive Passeports & Photos */
export function DocArchiveIcon({ size = 16, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M3.8 7.5 C3.8 6.4 4.7 5.5 5.8 5.5 H9.6 L11.4 7.5 H18.2 C19.3 7.5 20.2 8.4 20.2 9.5 V17.5 C20.2 18.6 19.3 19.5 18.2 19.5 H5.8 C4.7 19.5 3.8 18.6 3.8 17.5 Z" fill="currentColor" fillOpacity="0.09" />
      <circle cx="12" cy="13.2" r="2.1" />
    </svg>
  )
}

/** Aperçu rapide / fiche (œil géométrique fin) */
export function QuickPeekIcon({ size = 15, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M2.8 12 C5.2 7.8 8.3 6 12 6 C15.7 6 18.8 7.8 21.2 12 C18.8 16.2 15.7 18 12 18 C8.3 18 5.2 16.2 2.8 12 Z" fill="currentColor" fillOpacity="0.07" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  )
}

/** Passeport scanné */
export function PassportScanIcon({ size = 15, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <rect x="5" y="3.8" width="14" height="16.4" rx="2.4" fill="currentColor" fillOpacity="0.08" />
      <circle cx="12" cy="10.2" r="2.6" />
      <path d="M8.5 16.2 H15.5" />
    </svg>
  )
}

/** Dossiers incomplets — feuillet ouvert avec point d'attention */
export function FileWarningArchIcon({ size = 18, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M7 3.5 H13.5 L18 8 V19 C18 19.8 17.3 20.5 16.5 20.5 H7 C6.2 20.5 5.5 19.8 5.5 19 V5 C5.5 4.2 6.2 3.5 7 3.5 Z" fill="currentColor" fillOpacity="0.07" />
      <path d="M13.5 3.5 V8 H18" />
      <path d="M11.8 11.2 V14.6" />
      <circle cx="11.8" cy="17.2" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Portail Nusuk — globe méridien fin */
export function NusukPortalIcon({ size = 18, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <circle cx="12" cy="12" r="8.4" fill="currentColor" fillOpacity="0.07" />
      <ellipse cx="12" cy="12" rx="3.8" ry="8.4" />
      <path d="M4.2 9.2 H19.8 M4.2 14.8 H19.8" opacity="0.65" />
    </svg>
  )
}

/** Versements reçus — courbe ascendante géométrique */
export function TrendPaymentsIcon({ size = 18, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M4 17 L9.2 11.8 L13 15.2 L19.8 7.8" />
      <path d="M15.4 7.8 H19.8 V12.2" />
      <path d="M4 20 H20" opacity="0.35" />
    </svg>
  )
}

/** Flux récent — calendrier architectural fin */
export function CalendarFluxIcon({ size = 17, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2.6" fill="currentColor" fillOpacity="0.07" />
      <path d="M8.5 3.5 V7 M15.5 3.5 V7 M4 10.2 H20" />
      <path d="M8.5 14.5 H12.5" />
    </svg>
  )
}

/** Points d'attention — losange / triangle fin */
export function AttentionTriangleIcon({ size = 17, className, strokeWidth }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <path d="M12 4 L20.2 18.6 C20.6 19.3 20.1 20 19.3 20 H4.7 C3.9 20 3.4 19.3 3.8 18.6 L12 4 Z" fill="currentColor" fillOpacity="0.08" />
      <path d="M12 10.2 V14.2" />
      <circle cx="12" cy="16.8" r="0.75" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Module Services Agence — globe & arc de vol assorti à HajjBrandMarkIcon */
export function AgencyGlobeIcon({ size = 48, className, strokeWidth = 1.45 }: PilgrimIconProps) {
  return (
    <svg {...svgProps(size, className, strokeWidth)}>
      <circle cx="12" cy="12" r="7.8" fill="currentColor" fillOpacity="0.09" />
      <ellipse cx="12" cy="12" rx="3.6" ry="7.8" />
      <path d="M4.8 9.2 H19.2 M4.8 14.8 H19.2" opacity="0.6" />
      <path d="M4.2 17.4 C8.2 21 15.8 21 19.8 17.4" opacity="0.7" />
    </svg>
  )
}
