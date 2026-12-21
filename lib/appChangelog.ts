export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.7.0'
export const APP_RELEASE_CODENAME = 'Épuré, Sécurisé & Ultra-Léger'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'whatsapp-share-target',
    tag: 'Terrain',
    title: 'Partage direct depuis WhatsApp vers le scan',
    description:
      'Partagez un passeport reçu sur WhatsApp directement vers Agence Pro : il s’ouvre aussitôt dans Ajouter un pèlerin, prêt à être scanné.',
  },
  {
    id: 'receipt-badge-qr',
    tag: 'Documents',
    title: 'Reçu image HD WhatsApp & Carte QR pèlerin',
    description:
      'Générez un reçu de paiement visuel (PNG) ou une carte digitale pèlerin avec photo, hôtels et QR Code, à enregistrer ou envoyer en 1 clic.',
  },
  {
    id: 'swipe-templates',
    tag: 'Rapide',
    title: 'Glisser pour agir & messages WhatsApp prêts',
    description:
      'Glissez une carte pèlerin pour appeler, encaisser ou envoyer un message WhatsApp pré-rempli (rappel de solde, pièces manquantes, infos vol/hôtel).',
  },
  {
    id: 'direct-save-zoom',
    tag: 'Exports',
    title: 'Enregistrement direct sur téléphone & zoom passeport',
    description:
      'Nouveau bouton Enregistrer (sans partage ni impression) sur tous les PDF/ZIP, et visionneuse plein écran avec zoom à deux doigts sur les passeports.',
  },
  {
    id: 'privacy-wakelock-voice',
    tag: 'Confort',
    title: 'Confidentialité multitâche, anti-veille & dictée vocale',
    description:
      'Voile de confidentialité au changement d’application, écran maintenu éveillé pendant les scans/exports et micro vocal dans la recherche et les notes.',
  },
  {
    id: 'lightweight-speed',
    tag: 'Sécurité & Vitesse',
    title: 'Face ID / Empreinte PWA, compression auto & design allégé',
    description:
      'Déverrouillage biométrique en PWA, bannière accueil mobile avec filigrane Kaaba, cartes Dossiers épurées (Nusuk + actions rondes au glissement), PDF Enregistrer identique à Imprimer avec miniatures corrigées et compression automatique des images.',
  },
]
