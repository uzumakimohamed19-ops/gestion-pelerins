export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.13.2'
export const APP_RELEASE_CODENAME = 'Téléchargements Natifs, Splash Netflix & PIN PC'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'native-download-center',
    tag: 'Téléchargements',
    title: 'Téléchargements natifs sans Chrome + Mes téléchargements',
    description:
      'Enregistrement direct dans Téléchargements/AgencePro via MediaStore, barre de progression en temps réel, ouverture directe dans le lecteur natif, aperçu intégré PWA et historique dans le menu.',
  },
  {
    id: 'netflix-splash',
    tag: 'Démarrage',
    title: 'Ouverture cinématographique sobre façon Netflix (1,6 s)',
    description:
      'Nouvelle animation d’ouverture minimaliste 60 FPS avec la police géométrique Plus Jakarta Sans et sortie en zoom-avant rapide.',
  },
  {
    id: 'pc-pin-priority',
    tag: 'Confort PC',
    title: 'Priorité au code PIN sur PC (biométrie conservée sur mobile)',
    description:
      'Sur ordinateur, le pavé PIN s’ouvre immédiatement pour la saisie au clavier physique tout en gardant la biométrie en option.',
  },
  {
    id: 'director-live-keypad',
    tag: 'Direction & Clavier',
    title: 'Alertes Direction temps réel, clavier montants 0 ms & État général',
    description:
      'Notifications instantanées Direction avec auteur exact à chaque encaissement ou ajout, clavier montants compact ultra-réactif et en-tête État général optimisé.',
  },
]
