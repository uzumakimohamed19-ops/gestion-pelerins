export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.13.0'
export const APP_RELEASE_CODENAME = 'Clavier Montants Natif, Correctif Notifications & MAJ In-App'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'native-amount-keypad',
    tag: 'Clavier',
    title: 'Clavier numérique intégré pour tous les montants',
    description:
      'Un clavier propre à Agence Pro s’affiche automatiquement pour toute saisie financière (paiements, forfaits, dépenses, virements, compta) avec formatage en direct, touche 000 et ajouts rapides par devise.',
  },
  {
    id: 'android-notif-crash-fix',
    tag: 'Stabilité',
    title: 'Correction définitive du crash notifications Android',
    description:
      'Vérification native Firebase avant enregistrement push sur APK Android : activer les notifications ne ferme plus l’application et ne bloque plus le redémarrage.',
  },
  {
    id: 'in-app-apk-updater',
    tag: 'Mise à jour',
    title: 'Téléchargement & installation directe depuis l’application',
    description:
      'Suivi de téléchargement en temps réel (0 → 100 %) directement dans l’application, bouton de vérification manuelle dans le menu et installation en un tap.',
  },
  {
    id: 'capacitor-native-pro',
    tag: 'Natif',
    title: 'Échelle 1:1 verrouillée, biométrie prioritaire & mode sombre complet',
    description:
      'Affichage strictement fidèle à la PWA, biométrie prioritaire au déverrouillage, protection FLAG_SECURE, caméra HD passeport et mode sombre 100 % monochrome + bleu.',
  },
]
