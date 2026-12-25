export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.12.0'
export const APP_RELEASE_CODENAME = 'Pack Natif Capacitor Pro & Mode Sombre Parfait'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'capacitor-native-pro',
    tag: 'Natif',
    title: 'Échelle 1:1 verrouillée, Clavier, Caméra HD & Raccourcis d’icône',
    description:
      'Affichage strictement identique à la PWA même si le téléphone grossit les polices, gestion instantanée du clavier natif, caméra HD native pour passeports, mode portrait verrouillé et raccourcis par appui long sur l’icône.',
  },
  {
    id: 'biometric-security-shield',
    tag: 'Sécurité',
    title: 'Biométrie prioritaire, FLAG_SECURE & barre système synchronisée',
    description:
      'Déverrouillage immédiat par empreinte ou Face ID (avec repli automatique PIN), protection matérielle des écrans financiers dans le multitâche Android et barre système basse synchronisée au thème.',
  },
  {
    id: 'dark-mode-complete',
    tag: 'Thème',
    title: 'Mode sombre 100 % monochrome + bleu sans zones blanches',
    description:
      'Correction intégrale des contrastes et barres d’onglets sur PC et mobile, plus optimisation native de la page État général (recherche 60 FPS, export Excel natif et sélecteur de campagne).',
  },
  {
    id: 'native-push-updates',
    tag: 'Alertes',
    title: 'Notifications natives FCM/APNs & détection de mise à jour APK',
    description:
      'Prise en charge des notifications natives sur Android/iOS et alerte automatique dès qu’une nouvelle version Agence Pro est disponible en ligne.',
  },
]
