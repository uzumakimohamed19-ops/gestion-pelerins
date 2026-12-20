export type ChangelogIconKey =
  | 'sparkles'
  | 'smartphone'
  | 'download'
  | 'file'
  | 'zoom'
  | 'zap'

export interface ChangelogItem {
  id: string
  icon: ChangelogIconKey
  accentClass: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.5.0'
export const APP_RELEASE_TITLE = 'Expérience Mobile 100 % Native'
export const APP_RELEASE_DATE = 'Mise à jour majeure'

/**
 * Liste complète des nouveautés affichée aux utilisateurs sur l'écran de mise à jour
 * (style mise à jour système iOS / Android).
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'native-feel',
    icon: 'smartphone',
    accentClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    title: 'Navigation & gestes 100 % natifs',
    description:
      'Vibrations haptiques intelligentes sur Android et iOS (barre de navigation, scans, paiements), geste retour depuis le bord gauche et masquage automatique de la barre du bas à l’ouverture du clavier.',
  },
  {
    id: 'status-bar-ui',
    icon: 'sparkles',
    accentClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    title: 'Barre de statut iOS & Android harmonisée',
    description:
      'Affichage adapté aux encoches et Dynamic Island, icônes toujours lisibles même en mode sombre Android, et alertes en pilule parfaitement centrées en haut de l’écran.',
  },
  {
    id: 'direct-save-share',
    icon: 'download',
    accentClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    title: 'Enregistrement direct & Partage 1-clic',
    description:
      'Nouveau bouton « Enregistrer » pour sauvegarder vos PDF, passeports et archives ZIP directement sur votre téléphone sans partager ni imprimer, plus partage WhatsApp en 1 clic.',
  },
  {
    id: 'pdf-nusuk-exports',
    icon: 'file',
    accentClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    title: 'Listes PDF unifiées & Exports fiabilisés',
    description:
      'En-tête officiel avec logo et grand nom d’agence, campagne en cours, miniatures 480×640, option pour masquer totalement la finance et export passeports/photos garanti avec nommage propre « Prénom Nom ».',
  },
  {
    id: 'zoom-shortcuts',
    icon: 'zoom',
    accentClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
    title: 'Visionneuse Zoom & raccourcis terrain',
    description:
      'Zoom à deux doigts en plein écran sur les passeports, boutons Appeler et WhatsApp directs sur chaque carte pèlerin, tirer vers le bas pour actualiser et recherche rapide mobile.',
  },
  {
    id: 'speed-60fps',
    icon: 'zap',
    accentClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    title: 'Fluidité 60 FPS & raccourcis d’icône',
    description:
      'Préchargement instantané au toucher, écrans squelettes sans flash blanc, raccourcis par appui long sur l’icône d’accueil et pastille de suivi des dossiers incomplets.',
  },
]
