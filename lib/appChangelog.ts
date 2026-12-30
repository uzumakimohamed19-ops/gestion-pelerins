export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.13.3'
export const APP_RELEASE_CODENAME = 'En-tête Flottant Fluide & Paramètres Hajj'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'floating-header-fix',
    tag: 'Interface Mobile',
    title: 'Correction complète de l’en-tête flottant au défilement',
    description:
      'Correction du verrouillage sticky (overflow-x-clip), hauteur constante sans saut ni tremblement et hystérésis élargie sur Dossiers, Comptabilité, Virements, Documents, État général, Fiche Pèlerin et Paramètres.',
  },
  {
    id: 'hajj-settings-privacy',
    tag: 'Paramètres',
    title: 'Espace Paramètres Hajj & confidentialité des montants par PIN',
    description:
      'Nouvelle page Paramètres dédiée avec préférences d’affichage, confidentialité des montants protégée par PIN et maintien de l’écran actif.',
  },
  {
    id: 'native-download-center',
    tag: 'Téléchargements',
    title: 'Téléchargements natifs sans Chrome + Mes téléchargements',
    description:
      'Enregistrement direct dans Téléchargements/AgencePro via MediaStore, barre de progression en temps réel, ouverture directe dans le lecteur natif et historique dans le menu.',
  },
  {
    id: 'launch-animation',
    tag: 'Démarrage',
    title: 'Changement d’animation au démarrage & priorité PIN sur PC',
    description:
      'Ouverture fluide à écriture progressive et saisie directe du code PIN sur ordinateur (biométrie prioritaire conservée sur mobile).',
  },
]
