export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.13.1'
export const APP_RELEASE_CODENAME = 'Alertes Direction Temps Réel, Clavier 0 ms & État Général'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'director-live-alerts',
    tag: 'Direction',
    title: 'Alertes instantanées PC & téléphone à chaque encaissement ou ajout',
    description:
      'La Direction reçoit immédiatement une notification (temps réel + Push) à chaque encaissement ou ajout de pèlerin, en précisant exactement qui a effectué la saisie.',
  },
  {
    id: 'keypad-v2',
    tag: 'Clavier',
    title: 'Clavier montants compact & frappe instantanée 0 ms',
    description:
      'Nouveau clavier bancaire compact avec bouton OK intégré en haut, frappe sans latence, appui long sur Effacer et fermeture douce au tap extérieur.',
  },
  {
    id: 'etat-general-header',
    tag: 'Interface',
    title: 'En-tête État général corrigé & fluide (Mobile & PC)',
    description:
      'Correction du sticky mobile avec icônes flottantes au défilement et nouveau bandeau PC structuré et équilibré.',
  },
  {
    id: 'supabase-fast-apk',
    tag: 'Vitesse',
    title: 'APK allégé (35 Mo) & téléchargement rapide via CDN Supabase',
    description:
      'Téléchargement in-app accéléré (tampon 256 Ko + CDN Supabase) et correction définitive du crash notifications Android.',
  },
]
