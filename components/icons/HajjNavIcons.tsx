'use client'

import React from 'react'

export interface HajjIconProps {
  size?: number
  className?: string
  active?: boolean
  strokeWidth?: number
}

const baseSvgProps = (size: number, className?: string, strokeWidth = 1.72) => ({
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

/**
 * Emblème Agence Pro Hajj (En-tête Sidebar PC & Tiroir Mobile)
 * Kaaba architecturale + arc de vol discret.
 */
export function HajjBrandMarkIcon({ size = 20, className, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Cube isométrique de la Kaaba */}
      <path d="M12 4.5 L18.5 7.8 L12 11.1 L5.5 7.8 Z" fill="currentColor" fillOpacity="0.14" />
      <path d="M5.5 7.8 V15.4 L12 18.7 L18.5 15.4 V7.8" />
      <path d="M12 11.1 V18.7" />
      {/* Bandeau Hizam */}
      <path d="M5.5 10.6 L12 13.9 L18.5 10.6" strokeWidth="1.45" />
      {/* Arc de vol discret enveloppant */}
      <path d="M3.2 15.8 C5.8 20.6 14.5 22.2 20.4 17.6" strokeWidth="1.4" opacity="0.72" />
      <path d="M18.6 5.1 L21.1 4.2 L20.1 6.7" strokeWidth="1.5" />
    </svg>
  )
}

/**
 * Comparateur Multi-Campagnes — Colonnes comparatives architecturales
 */
export function CampaignCompareIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <path d="M4 19.5 H20" />
      <rect
        x="5.5"
        y="11"
        width="3.6"
        height="8.5"
        rx="1"
        fill="currentColor"
        fillOpacity={active ? 0.2 : 0}
      />
      <rect
        x="10.2"
        y="7.5"
        width="3.6"
        height="12"
        rx="1"
        fill="currentColor"
        fillOpacity={active ? 0.2 : 0}
      />
      <rect
        x="14.9"
        y="4.5"
        width="3.6"
        height="15"
        rx="1"
        fill="currentColor"
        fillOpacity={active ? 0.25 : 0}
      />
    </svg>
  )
}

/**
 * Tableau de bord — Kaaba minimaliste en perspective architecturale
 */
export function KaabaDashboardIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <path
        d="M12 3.5 L20 7.5 L12 11.5 L4 7.5 Z"
        fill="currentColor"
        fillOpacity={active ? 0.2 : 0}
      />
      <path
        d="M12 11.5 L20 7.5 V16.5 L12 20.5 Z"
        fill="currentColor"
        fillOpacity={active ? 0.1 : 0}
      />
      <path d="M4 7.5 V16.5 L12 20.5 L20 16.5 V7.5" />
      <path d="M12 11.5 V20.5" />
      {/* Bandeau supérieur Hizam */}
      <path d="M4 10.6 L12 14.6 L20 10.6" strokeWidth="1.5" />
      {/* Bab al-Kaaba */}
      <path d="M15.4 15.3 V18.6" strokeWidth="1.65" />
    </svg>
  )
}

/**
 * Pèlerins — Deux pèlerins en Ihram stylisés géométriquement
 */
export function PilgrimsGroupIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Pèlerin principal */}
      <circle cx="9.2" cy="7.4" r="2.7" fill="currentColor" fillOpacity={active ? 0.16 : 0} />
      <path
        d="M3.6 19.6 C3.6 15.6 6 13.4 9.2 13.4 C12.4 13.4 14.8 15.6 14.8 19.6"
        fill="currentColor"
        fillOpacity={active ? 0.12 : 0}
      />
      {/* Drapé diagonal discret de l'Ihram */}
      <path d="M6.3 14.3 L11.5 19" strokeWidth="1.45" />
      {/* Compagnon de groupe */}
      <circle cx="16.5" cy="8.7" r="2.1" />
      <path d="M15.3 14 C18 14 20.4 15.8 20.4 19.6" />
    </svg>
  )
}

/**
 * Ajouter — Passeport biométrique avec symbole + d'ajout / scan
 */
export function PassportAddIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Livret passeport */}
      <path
        d="M13.2 3.8 H6.4 C5.1 3.8 4 4.9 4 6.2 V17.8 C4 19.1 5.1 20.2 6.4 20.2 H15.4 C16.7 20.2 17.8 19.1 17.8 17.8 V11.4"
        fill="currentColor"
        fillOpacity={active ? 0.12 : 0}
      />
      {/* Emblème globe passeport */}
      <circle cx="10.8" cy="11.5" r="2.7" strokeWidth="1.5" />
      <path d="M8.2 11.5 H13.4" strokeWidth="1.35" />
      {/* Ligne MRZ */}
      <path d="M7.6 17 H14" strokeWidth="1.55" />
      {/* Symbole + */}
      <path d="M18 3.8 V8.8" strokeWidth="1.85" />
      <path d="M15.5 6.3 H20.5" strokeWidth="1.85" />
    </svg>
  )
}

/**
 * Hôtels & Chambres — Résidence couronnée d'un dôme architectural (La Mecque / Médine)
 */
export function MedinaHotelIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Dôme supérieur */}
      <path
        d="M8.2 10.6 C8.2 7.5 9.9 5.6 12 4.5 C14.1 5.6 15.8 7.5 15.8 10.6"
        fill="currentColor"
        fillOpacity={active ? 0.2 : 0}
      />
      <path d="M12 4.5 V2.9" strokeWidth="1.55" />
      {/* Façade résidence */}
      <path
        d="M4.6 20.2 V11.4 C4.6 10.95 4.95 10.6 5.4 10.6 H18.6 C19.05 10.6 19.4 10.95 19.4 11.4 V20.2"
        fill="currentColor"
        fillOpacity={active ? 0.08 : 0}
      />
      <path d="M3.2 20.2 H20.8" />
      {/* Porte en arche Mihrab */}
      <path d="M10.1 20.2 V16.4 C10.1 15.1 11 14.2 12 14.2 C13 14.2 13.9 15.1 13.9 16.4 V20.2" />
      {/* Fenêtres de chambres */}
      <path d="M7.4 13.6 V15.2" strokeWidth="1.65" />
      <path d="M16.6 13.6 V15.2" strokeWidth="1.65" />
    </svg>
  )
}

/**
 * Documents — Passeport ouvert avec cadre photo & tampon de visa officiel
 */
export function VisaPassportOpenIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Double page passeport */}
      <path
        d="M3.4 6 C3.4 5 4.2 4.2 5.2 4.2 H9.8 C11 4.2 12 5.2 12 6.4 V19.4 C12 18.6 11.2 18 10.2 18 H5.2 C4.2 18 3.4 17.2 3.4 16.2 V6 Z"
        fill="currentColor"
        fillOpacity={active ? 0.14 : 0}
      />
      <path
        d="M20.6 6 C20.6 5 19.8 4.2 18.8 4.2 H14.2 C13 4.2 12 5.2 12 6.4 V19.4 C12 18.6 12.8 18 13.8 18 H18.8 C19.8 18 20.6 17.2 20.6 16.2 V6 Z"
        fill="currentColor"
        fillOpacity={active ? 0.08 : 0}
      />
      {/* Photo d'identité + MRZ page gauche */}
      <rect x="5.9" y="7" width="3.5" height="4.2" rx="0.7" strokeWidth="1.45" />
      <path d="M5.9 14.3 H9.5" strokeWidth="1.45" />
      {/* Tampon circulaire de visa page droite */}
      <circle cx="16.3" cy="9.8" r="2.1" strokeWidth="1.45" />
      <path d="M14.5 14.3 H18.1" strokeWidth="1.45" />
    </svg>
  )
}

/**
 * État général — Boussole Qibla / Pilotage de campagne
 */
export function QiblaCompassStatsIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <circle cx="12" cy="12" r="8.6" fill="currentColor" fillOpacity={active ? 0.1 : 0} />
      {/* Repères cardinaux fins */}
      <path d="M12 3.6 V5.2 M12 18.8 V20.4 M3.6 12 H5.2 M18.8 12 H20.4" strokeWidth="1.45" />
      {/* Aiguille losange orientée */}
      <path
        d="M15.7 8.3 L13.4 13.4 L8.3 15.7 L10.6 10.6 Z"
        fill="currentColor"
        fillOpacity={active ? 0.28 : 0.1}
      />
    </svg>
  )
}

/**
 * Comptabilité — Grand livre de caisse / coffre architectural
 */
export function TreasuryLedgerIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <rect
        x="3.5"
        y="5"
        width="17"
        height="14"
        rx="2.6"
        fill="currentColor"
        fillOpacity={active ? 0.12 : 0}
      />
      <path d="M3.5 9.2 H20.5" />
      {/* Barres de suivi financier */}
      <path d="M7.2 15.6 V13.6" strokeWidth="1.8" />
      <path d="M10.2 15.6 V12" strokeWidth="1.8" />
      {/* Sceau pièce / encaissement */}
      <circle cx="15.8" cy="13.9" r="2.1" fill="currentColor" fillOpacity={active ? 0.22 : 0} />
    </svg>
  )
}

/**
 * Virements — Flux international & avion de transfert
 */
export function FlightTransferIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Voie haute : avion stylisé en transfert */}
      <path d="M3.8 8.6 H19.2" />
      <path
        d="M13.2 4.6 L19.6 8.6 L13.2 12.6 L14.8 8.6 Z"
        fill="currentColor"
        fillOpacity={active ? 0.26 : 0.08}
      />
      {/* Voie basse : flux retour */}
      <path d="M20.2 16.4 H5.4" />
      <path d="M8.6 13.6 L5.2 16.4 L8.6 19.2" />
    </svg>
  )
}

/**
 * Quitter — Portail en arche (Bab) avec flèche de sortie
 */
export function ArchwayExitIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Arche Bab */}
      <path
        d="M13.6 19.8 H5.2 V10.8 C5.2 6.8 7.6 4.4 9.6 3.7 C11.4 4.3 13 5.7 13.7 7.6"
        fill="currentColor"
        fillOpacity={active ? 0.12 : 0}
      />
      {/* Flèche de sortie vers l'accueil */}
      <path d="M11 12.6 H20" />
      <path d="M17.2 9.8 L20 12.6 L17.2 15.4" />
    </svg>
  )
}

/**
 * Verrouiller — Cadenas en arche Mihrab
 */
export function MihrabLockIcon({ size = 18, className, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      {/* Anse en arche pointue */}
      <path d="M8.2 10.6 V8.3 C8.2 5.9 9.9 4.2 12 3.4 C14.1 4.2 15.8 5.9 15.8 8.3 V10.6" />
      {/* Corps du cadenas */}
      <rect x="5" y="10.6" width="14" height="9.6" rx="2.5" />
      {/* Serrure minimaliste */}
      <path d="M12 14.2 V16.7" strokeWidth="1.85" />
    </svg>
  )
}

/**
 * Admin — Étoile géométrique architecturale (sceau d'administration)
 */
export function AdminSealIcon({ size = 18, className, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <path d="M12 3.4 L19.2 6.6 V12.2 C19.2 16.4 16.1 19.4 12 20.8 C7.9 19.4 4.8 16.4 4.8 12.2 V6.6 Z" />
      <path d="M9.3 12.1 L11.2 14 L15 10.1" />
    </svg>
  )
}

/**
 * Centre Push — Cloche architecturale avec onde d'appel
 */
export function PushMinaretIcon({ size = 18, className, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <path d="M6.4 15.8 V10.6 C6.4 7.4 8.8 5 12 5 C15.2 5 17.6 7.4 17.6 10.6 V15.8 L19.4 17.6 H4.6 L6.4 15.8 Z" />
      <path d="M10.2 20 C10.7 20.6 11.3 20.9 12 20.9 C12.7 20.9 13.3 20.6 13.8 20" />
      <path d="M12 3.2 V5" />
    </svg>
  )
}

/**
 * Paramètres — Rosace géométrique architecturale (engrenage sobre)
 */
export function SettingsCompassIcon({ size = 18, className, active, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity={active ? 0.2 : 0} />
      <path d="M12 3.2 V5.6 M12 18.4 V20.8 M3.2 12 H5.6 M18.4 12 H20.8 M5.8 5.8 L7.5 7.5 M16.5 16.5 L18.2 18.2 M18.2 5.8 L16.5 7.5 M7.5 16.5 L5.8 18.2" />
      <circle cx="12" cy="12" r="6.4" />
    </svg>
  )
}

/**
 * Déconnexion — Sortie épurée assortie au trait architectural
 */
export function SignOutPortalIcon({ size = 18, className, strokeWidth }: HajjIconProps) {
  return (
    <svg {...baseSvgProps(size, className, strokeWidth)}>
      <path d="M10.5 4.5 H6.5 C5.4 4.5 4.5 5.4 4.5 6.5 V17.5 C4.5 18.6 5.4 19.5 6.5 19.5 H10.5" />
      <path d="M10 12 H19.5" />
      <path d="M16.5 9 L19.5 12 L16.5 15" />
    </svg>
  )
}
