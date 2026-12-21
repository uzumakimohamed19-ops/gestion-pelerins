export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.8.0'
export const APP_RELEASE_CODENAME = 'Finitions Natives & PDF Identique'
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
    title: 'PDF Enregistrer 100 % identique à Imprimer & zoom passeport',
    description:
      'Le fichier PDF enregistré reproduit exactement au pixel près la mise en page Imprimer (avec toutes les photos miniatures), et visionneuse plein écran zoomable sur les passeports.',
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
    tag: 'Finition',
    title: 'Feuille Aperçu native, zéro scroll parasite & Face ID PWA',
    description:
      'Nouvel Aperçu épuré avec switchs iOS et encaissement rapide (+100k/+500k/Solder), verrouillage strict du scroll derrière toutes les modales, bannière mobile harmonisée avec la barre de statut et Face ID/Empreinte en PWA.',
  },
]
