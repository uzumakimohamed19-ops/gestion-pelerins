export interface ChangelogItem {
  id: string
  tag: string
  title: string
  description: string
}

export const APP_RELEASE_VERSION = '2.9.0'
export const APP_RELEASE_CODENAME = 'Expérience PC Pro & Profil Pèlerin Unifié'
export const APP_DEV_NAME = 'Mohamed Koné'
export const APP_DEV_ROLE = 'Développeur Full Stack'

/**
 * Journal de version affiché sur l'écran de mise à jour Agence Pro.
 */
export const APP_RELEASE_HIGHLIGHTS: ChangelogItem[] = [
  {
    id: 'pc-command-palette',
    tag: 'PC Pro',
    title: 'Palette de commandes globale Ctrl + K',
    description:
      'Depuis n’importe quelle page sur ordinateur, appuyez sur Ctrl + K pour trouver instantanément un pèlerin, ouvrir une page ou verrouiller votre profil au clavier.',
  },
  {
    id: 'pc-pelerin-profile',
    tag: 'Profil PC',
    title: 'Fiche Pèlerin PC moderne sans étirement',
    description:
      'Design épuré inspiré du mobile et centré pour grand écran : colonne identité + balance financière fixe à gauche, onglets Dossier/Paiements/Voyage à droite, navigation Précédent/Suivant, reçu individuel par versement et sauvegarde Ctrl + S.',
  },
  {
    id: 'pc-table-slideover',
    tag: 'Tableau PC',
    title: 'Tableau Pèlerins triable, tiroir Aperçu droit & copie 1 clic',
    description:
      'En-tête collant, tri par colonne, densité Confort/Compact, sélection directe avec barre d’actions flottante, aperçu passeport en 1 clic et tiroir latéral navigable aux flèches ↑/↓.',
  },
  {
    id: 'pc-dashboard-insights',
    tag: 'Pilotage',
    title: 'Tableau de bord PC enrichi & campagne dynamique',
    description:
      'Année de campagne dynamique dans la bannière, bouton confidentialité sur les montants, graphique léger de répartition des paiements (Soldés/Partiels/Non payés) et dossiers récents cliquables.',
  },
  {
    id: 'direct-save-zoom',
    tag: 'Exports',
    title: 'PDF Enregistrer 100 % identique à Imprimer & zoom passeport',
    description:
      'Le fichier PDF enregistré reproduit exactement la mise en page Imprimer (avec toutes les photos miniatures), et visionneuse plein écran zoomable sur les passeports.',
  },
  {
    id: 'lightweight-speed',
    tag: 'Mobile',
    title: 'Expérience mobile native, verrou scroll & Face ID PWA',
    description:
      'Feuille Aperçu native avec switchs iOS, verrouillage strict du scroll arrière-plan sur toutes les modales, bannière mobile harmonisée avec la barre de statut et Face ID/Empreinte en PWA.',
  },
]
