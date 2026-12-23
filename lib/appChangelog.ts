export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.10.0'
export const APP_RELEASE_CODENAME = 'Mode Sombre Monochrome & Synchronisation Kaaba'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'monochrome-dark-mode',
    tag: 'Mode Sombre',
    title: 'Mode sombre monochrome mat (PC & Mobile)',
    description:
      'Palette sombre sobre sans reflet ni halo lumineux (#0E1014 / #161920), accent unique bleu #2563EB, transition concave de la barre latérale préservée à l’identique et barre de statut mobile synchronisée.',
  },
  {
    id: 'initial-sync-kaaba',
    tag: 'Synchro',
    title: 'Barre de chargement initiale 1 → 100 % avec icône Kaaba',
    description:
      'Lors d’une première connexion sur un nouvel appareil ou après déconnexion/reconnexion, une barre animée avec emblème Kaaba suit en temps réel la synchronisation locale de vos données.',
  },
  {
    id: 'pc-compta-redesign',
    tag: 'Comptabilité',
    title: 'Refonte complète de la Comptabilité PC & recadrage Nusuk v3',
    description:
      'Nouvelle mise en page centrée à 2 colonnes (vert bénéfice / rouge dépense), grand livre bancaire fluide et détection intelligente des photos Nusuk 480×640 parfaitement centrées.',
  },
  {
    id: 'pc-command-palette',
    tag: 'PC Pro',
    title: 'Palette de commandes Ctrl + K & Fiche Pèlerin unifiée',
    description:
      'Recherche clavier instantanée, saisie passeport simplifiée (glisser-déposer et Ctrl + V) et fiche pèlerin PC épurée avec navigation Précédent/Suivant.',
  },
]
