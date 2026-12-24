export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.11.0'
export const APP_RELEASE_CODENAME = 'Tiroirs 60 FPS, Icônes Hajj & Expérience Native'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'native-sheets-60fps',
    tag: 'Fluidité',
    title: 'Tiroirs 60 FPS GPU, fermeture au swipe & bouton Fermer',
    description:
      'Suppression du pull-to-refresh conflictuel, moteur de glissement 60 FPS avec effet de profondeur iOS (Scale-Back), poignée réactive au toucher et bouton Fermer en bas de chaque tiroir.',
  },
  {
    id: 'bespoke-hajj-icons',
    tag: 'Identité',
    title: 'Icônes SVG Pèlerinage & tiroir mobile minimaliste',
    description:
      'Nouvelle famille d’icônes architecturales sur mesure (Kaaba, Ihram, Passeport, Dôme de Médine, Boussole Qibla, Avion de transfert) et tiroir + mobile épuré sans cartes avec icônes 32 px.',
  },
  {
    id: 'native-polish-controls',
    tag: 'Natif',
    title: 'Curseur glissant iOS, dossiers récents & mode Comptoir',
    description:
      'Sélecteurs à curseur glissant GPU, dossiers consultés récemment dans la recherche mobile et Ctrl + K, en-têtes adaptatifs au scroll, transitions directionnelles et masquage rapide des montants.',
  },
  {
    id: 'monochrome-dark-kaaba',
    tag: 'Thème',
    title: 'Mode sombre 100 % monochrome + bleu & synchro Kaaba',
    description:
      'Thème sombre mat sans reflet sur toutes les pages (y compris Accueil, Profil et Connexion) et barre de synchronisation initiale 1 → 100 % avec icône Kaaba.',
  },
]
