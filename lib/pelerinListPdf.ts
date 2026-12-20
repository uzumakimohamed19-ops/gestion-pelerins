import { Capacitor } from '@capacitor/core'
import { getPassportPublicUrl } from '@/lib/hajjPassport'
import {
  HAJJ_CURRENCIES,
  formatHajjMoney,
  groupTotalsByCurrency,
  normalizeHajjCurrency,
  type HajjCurrency,
} from '@/lib/hajjCurrency'
import { supabase } from '@/lib/supabase'
import { saveBlobToDevice, shareBlobNatively } from '@/lib/nativeShare'
import { nativeToast } from '@/lib/nativeFeedback'
import { hapticError, hapticSuccess } from '@/lib/nativeHaptics'

export interface PelerinPdfItem {
  id?: string | number
  prenom?: string | null
  nom_complet?: string | null
  num_passeport?: string | null
  date_naissance?: string | null
  date_expiration?: string | null
  sexe?: string | null
  telephone_pelerin?: string | null
  reference?: string | null
  agence_ou_personne_associee?: string | null
  agences?: { nom_agence?: string | null } | null
  document_url?: string | null
  photo_url?: string | null
  sur_plateforme_gouv?: boolean | number | null
  sur_plateforme_nusuk?: boolean | number | null
  prix_package?: number | null
  total_paye?: number | null
  devise?: HajjCurrency | string | null
  campagne?: string | number | null
  hotel_mecque?: string | null
  hotel_medine?: string | null
}

export interface AgencyPdfBranding {
  id?: string | null
  nom_agence: string
  logo_url?: string | null
  telephone_agence?: string | null
  adresse_agence?: string | null
}

export interface PelerinPdfOptions {
  includePhotos: boolean
  includePassport: boolean
  includePhone: boolean
  includeAgency: boolean
  includeDossierStatus: boolean
  includeReference: boolean
  includeBirthDate: boolean
  includeHotels: boolean
  includeFinance: boolean
  /** Affiché UNIQUEMENT si includeFinance === true */
  includePaymentStatus: boolean
  orientation: 'auto' | 'portrait' | 'landscape'
  /** Option transitoire : 'save' enregistre le .pdf directement sur l'appareil, 'share' ouvre le partage, 'print' imprime */
  deliveryMode?: 'save' | 'share' | 'print'
}

export const DEFAULT_PELERIN_PDF_OPTIONS: PelerinPdfOptions = {
  includePhotos: false,
  includePassport: true,
  includePhone: true,
  includeAgency: true,
  includeDossierStatus: true,
  includeReference: false,
  includeBirthDate: false,
  includeHotels: false,
  includeFinance: false,
  includePaymentStatus: false,
  orientation: 'auto',
}

const PDF_OPTIONS_STORAGE_KEY = 'hajj_unified_pdf_options_v1'

export function loadSavedPdfOptions(canViewAmounts: boolean): PelerinPdfOptions {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_PELERIN_PDF_OPTIONS }
  }
  try {
    const raw = localStorage.getItem(PDF_OPTIONS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PELERIN_PDF_OPTIONS }
    const parsed = JSON.parse(raw) as Partial<PelerinPdfOptions>
    const includeFinance = canViewAmounts ? Boolean(parsed.includeFinance) : false
    return {
      includePhotos: Boolean(parsed.includePhotos),
      includePassport: parsed.includePassport ?? true,
      includePhone: parsed.includePhone ?? true,
      includeAgency: parsed.includeAgency ?? true,
      includeDossierStatus: parsed.includeDossierStatus ?? true,
      includeReference: Boolean(parsed.includeReference),
      includeBirthDate: Boolean(parsed.includeBirthDate),
      includeHotels: Boolean(parsed.includeHotels),
      includeFinance,
      includePaymentStatus: includeFinance ? Boolean(parsed.includePaymentStatus ?? true) : false,
      orientation:
        parsed.orientation === 'portrait' || parsed.orientation === 'landscape'
          ? parsed.orientation
          : 'auto',
    }
  } catch {
    return { ...DEFAULT_PELERIN_PDF_OPTIONS }
  }
}

export function savePdfOptions(opts: PelerinPdfOptions) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(PDF_OPTIONS_STORAGE_KEY, JSON.stringify(opts))
  } catch {}
}

export function resolveAgencyLogoUrl(
  agencyId?: string | null,
  logoBase64?: string | null
): string | null {
  if (logoBase64 && (logoBase64.startsWith('data:image') || logoBase64.startsWith('http'))) {
    return logoBase64
  }
  if (typeof window !== 'undefined' && agencyId) {
    try {
      const cached = localStorage.getItem(`agency_receipt_logo_${agencyId}`)
      if (cached && cached.startsWith('data:image')) return cached
    } catch {}
  }
  if (agencyId) {
    try {
      const { data } = supabase.storage
        .from('agency-assets')
        .getPublicUrl(`logos/logo_${agencyId}.png`)
      if (data?.publicUrl) return data.publicUrl
    } catch {}
  }
  return null
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatDateShort(dateStr?: string | null): string {
  if (!dateStr) return '—'
  const clean = String(dateStr).trim()
  if (!clean) return '—'
  // YYYY-MM-DD -> DD/MM/YYYY
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  return clean
}

function formatCampagneLabel(campagne: number | string | 'all' | null | undefined): string {
  if (campagne === 'all' || campagne === null || campagne === undefined || campagne === '') {
    return 'Toutes les campagnes'
  }
  const s = String(campagne).trim()
  if (/campagne/i.test(s)) return s
  return `Campagne Hajj ${s}`
}

function getPaymentStatus(p: PelerinPdfItem): {
  key: 'complet' | 'partiel' | 'non_paye'
  label: string
  bg: string
  color: string
} {
  const paye = Number(p.total_paye || 0)
  const prix = Number(p.prix_package || 0)
  if (prix > 0 && paye >= prix) {
    return { key: 'complet', label: 'Soldé', bg: '#ecfdf5', color: '#047857' }
  }
  if (paye > 0) {
    return prix > 0
      ? { key: 'partiel', label: 'Partiel', bg: '#fffbeb', color: '#b45309' }
      : { key: 'complet', label: 'Payé', bg: '#ecfdf5', color: '#047857' }
  }
  return { key: 'non_paye', label: 'Impayé', bg: '#fef2f2', color: '#b91c1c' }
}

export interface GeneratePelerinPdfParams {
  items: PelerinPdfItem[]
  title: string
  campagne: number | string | 'all'
  branding: AgencyPdfBranding
  options: PelerinPdfOptions
  canViewAmounts?: boolean
  numberMap?: Map<string, number>
}

async function loadImageAsDataUrl(src: string | null | undefined): Promise<string | null> {
  if (!src) return null
  if (src.startsWith('data:image/')) return src
  try {
    const res = await fetch(src, { mode: 'cors', credentials: 'omit' })
    if (!res.ok) return null
    const blob = await res.blob()
    if (!blob || blob.size === 0) return null
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
      reader.onerror = () => resolve(null)
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

function formatSafePdfFilename(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || 'Liste Pelerins'
  )
}

/**
 * Génère un vrai fichier PDF (jsPDF + autoTable) reprenant exactement le même
 * modèle (logo + nom d'agence en grande police + campagne en cours + miniatures + règle stricte finance),
 * puis soit l'enregistre directement sur l'appareil ('save'), soit l'ouvre dans le partage natif ('share').
 */
export async function sharePelerinListPDF(
  params: GeneratePelerinPdfParams,
  mode: 'share' | 'save' = 'share'
): Promise<void> {
  const { items, title, campagne, branding, options, canViewAmounts = true, numberMap } = params

  const showFinance = Boolean(canViewAmounts && options.includeFinance)
  const showPaymentStatus = Boolean(showFinance && options.includePaymentStatus)
  const campagneLabel = formatCampagneLabel(campagne)
  const nomAgence = (branding.nom_agence || 'AGENCE DE VOYAGE').trim().toUpperCase()
  const datePrint = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  nativeToast(
    mode === 'save' ? 'Enregistrement du PDF en cours...' : 'Préparation du PDF à partager...',
    'info',
    2200
  )

  try {
    const normalizedItems = items.map((p) => ({
      ...p,
      devise: normalizeHajjCurrency(p.devise),
      total_paye: Number(p.total_paye || 0),
      prix_package: Number(p.prix_package || 0),
      sur_plateforme_gouv: Boolean(p.sur_plateforme_gouv),
      sur_plateforme_nusuk: Boolean(p.sur_plateforme_nusuk),
    }))

    const hasAnyPackagePrice = normalizedItems.some((p) => p.prix_package > 0)

    let colCount = 2
    if (options.includePhotos) colCount += 1
    if (options.includePassport) colCount += 1
    if (options.includeBirthDate) colCount += 1
    if (options.includeAgency) colCount += 1
    if (options.includeReference) colCount += 1
    if (options.includeHotels) colCount += 1
    if (options.includeDossierStatus) colCount += 3
    if (showFinance) colCount += hasAnyPackagePrice ? 3 : 1
    if (showPaymentStatus) colCount += 1

    const isLandscape =
      options.orientation === 'landscape' ||
      (options.orientation === 'auto' && colCount >= 7)

    // Charger logo + miniatures photos en parallèle si demandées
    const logoDataUrl = await loadImageAsDataUrl(branding.logo_url)
    const photoMap = new Map<number, string>()
    if (options.includePhotos) {
      const limit = 4
      let idx = 0
      const workers = Array.from({ length: Math.min(limit, normalizedItems.length) }, async () => {
        while (idx < normalizedItems.length) {
          const i = idx++
          const url = getPassportPublicUrl(normalizedItems[i].photo_url)
          const dataUrl = await loadImageAsDataUrl(url)
          if (dataUrl) photoMap.set(i, dataUrl)
        }
      })
      await Promise.all(workers)
    }

    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ])

    const doc = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: 'a4',
    })

    const pageWidth = doc.internal.pageSize.getWidth()
    const marginX = 10

    // Bandeau bleu officiel d'en-tête
    doc.setFillColor(30, 58, 138)
    doc.roundedRect(marginX, 9, pageWidth - marginX * 2, 28, 3, 3, 'F')

    let textStartX = marginX + 5
    if (logoDataUrl) {
      try {
        doc.setFillColor(255, 255, 255)
        doc.roundedRect(marginX + 4, 12, 22, 22, 2.5, 2.5, 'F')
        const imgFmt = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG'
        doc.addImage(logoDataUrl, imgFmt, marginX + 5.5, 13.5, 19, 19)
        textStartX = marginX + 30
      } catch {
        // Ignore si format logo exotique
      }
    }

    // Nom d'agence en très grande police
    doc.setTextColor(255, 255, 255)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(19)
    doc.text(nomAgence, textStartX, 19.5, { maxWidth: pageWidth - textStartX - 48 })

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(219, 234, 254)
    doc.text(`${campagneLabel.toUpperCase()}  •  ${title}`, textStartX, 26.5, {
      maxWidth: pageWidth - textStartX - 48,
    })

    const contactLine = [branding.telephone_agence, branding.adresse_agence]
      .filter(Boolean)
      .join(' • ')
    if (contactLine) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.text(contactLine, textStartX, 32.5, { maxWidth: pageWidth - textStartX - 48 })
    }

    // Date & compteur à droite
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(191, 219, 254)
    doc.text(`Édité le ${datePrint}`, pageWidth - marginX - 4, 18, { align: 'right' })
    doc.setFontSize(10.5)
    doc.setTextColor(255, 255, 255)
    doc.text(`${normalizedItems.length} pèlerin(s)`, pageWidth - marginX - 4, 26, {
      align: 'right',
    })

    // En-têtes dynamiques
    const headRow: string[] = ['#']
    if (options.includePhotos) headRow.push('Photo')
    headRow.push('Pèlerin')
    if (options.includePassport) headRow.push('Passeport')
    if (options.includeBirthDate) headRow.push('Naissance / Sexe')
    if (options.includeAgency) headRow.push('Agence / Associé')
    if (options.includeReference) headRow.push('Référence')
    if (options.includeHotels) headRow.push('Hôtels')
    if (options.includeDossierStatus) {
      headRow.push('Dossier', 'Gouv', 'Nusuk')
    }
    if (showFinance) {
      if (hasAnyPackagePrice) headRow.push('Forfait', 'Payé', 'Reste')
      else headRow.push('Montant Payé')
    }
    if (showPaymentStatus) headRow.push('Statut')

    const photoColIdx = options.includePhotos ? 1 : -1

    const bodyRows = normalizedItems.map((p, i) => {
      const displayNum =
        p.id != null && numberMap?.has(String(p.id)) ? numberMap.get(String(p.id)) : i + 1
      const fullName = `${p.prenom || ''} ${p.nom_complet || ''}`.trim().toUpperCase() || '—'
      const pelerinText =
        options.includePhone && p.telephone_pelerin
          ? `${fullName}\n${p.telephone_pelerin}`
          : fullName

      const row: string[] = [String(displayNum)]
      if (options.includePhotos) row.push('')
      row.push(pelerinText)

      if (options.includePassport) {
        const exp = p.date_expiration ? `\nExp. ${formatDateShort(p.date_expiration)}` : ''
        row.push(`${p.num_passeport || '—'}${exp}`)
      }
      if (options.includeBirthDate) {
        const sx = p.sexe ? ` (${String(p.sexe).toUpperCase()})` : ''
        row.push(`${formatDateShort(p.date_naissance)}${sx}`)
      }
      if (options.includeAgency) {
        row.push(p.agences?.nom_agence || p.agence_ou_personne_associee || '—')
      }
      if (options.includeReference) {
        row.push(p.reference || '—')
      }
      if (options.includeHotels) {
        const hm = p.hotel_mecque ? `Mecque: ${p.hotel_mecque}` : ''
        const hd = p.hotel_medine ? `Médine: ${p.hotel_medine}` : ''
        row.push([hm, hd].filter(Boolean).join(' • ') || '—')
      }
      if (options.includeDossierStatus) {
        row.push(
          p.document_url ? 'OK' : '—',
          p.sur_plateforme_gouv ? 'OK' : '—',
          p.sur_plateforme_nusuk ? 'OK' : '—'
        )
      }
      if (showFinance) {
        const reste = Math.max(0, p.prix_package - p.total_paye)
        if (hasAnyPackagePrice) {
          row.push(
            p.prix_package > 0 ? formatHajjMoney(p.prix_package, p.devise) : '—',
            p.total_paye > 0 ? formatHajjMoney(p.total_paye, p.devise) : '—',
            p.prix_package > 0 ? formatHajjMoney(reste, p.devise) : '—'
          )
        } else {
          row.push(p.total_paye > 0 ? formatHajjMoney(p.total_paye, p.devise) : '—')
        }
      }
      if (showPaymentStatus) {
        row.push(getPaymentStatus(p).label)
      }
      return row
    })

    autoTable(doc, {
      startY: 41,
      margin: { left: marginX, right: marginX, bottom: 14 },
      head: [headRow],
      body: bodyRows,
      styles: {
        fontSize: options.includePhotos ? 8 : 8.5,
        cellPadding: options.includePhotos ? 2 : 2.2,
        valign: 'middle',
        textColor: [15, 23, 42],
        lineColor: [226, 232, 240],
        lineWidth: 0.15,
        minCellHeight: options.includePhotos ? 15 : 8,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontStyle: 'bold',
        fontSize: 7.5,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        ...(photoColIdx >= 0 ? { [photoColIdx]: { cellWidth: 13, halign: 'center' } } : {}),
      },
      didDrawCell: (data) => {
        if (
          options.includePhotos &&
          data.section === 'body' &&
          data.column.index === photoColIdx
        ) {
          const img = photoMap.get(data.row.index)
          if (img) {
            try {
              const fmt = img.includes('image/png') ? 'PNG' : 'JPEG'
              const imgW = 9.5
              const imgH = 12.6
              const x = data.cell.x + (data.cell.width - imgW) / 2
              const y = data.cell.y + (data.cell.height - imgH) / 2
              doc.addImage(img, fmt, x, y, imgW, imgH)
            } catch {
              // ignore image draw error
            }
          }
        }
      },
    })

    const pdfBlob = doc.output('blob')
    const fileName = `${formatSafePdfFilename(`${title} ${nomAgence} ${campagneLabel}`)}.pdf`

    if (mode === 'save') {
      await saveBlobToDevice({
        blob: pdfBlob,
        fileName,
        mimeType: 'application/pdf',
      })
      hapticSuccess()
      nativeToast('PDF enregistré dans vos fichiers', 'success')
      return
    }

    const shareRes = await shareBlobNatively({
      blob: pdfBlob,
      fileName,
      title: `${nomAgence} — ${title}`,
      text: `${title} (${campagneLabel}) — ${normalizedItems.length} pèlerin(s)`,
      mimeType: 'application/pdf',
    })

    if (shareRes === 'shared') {
      hapticSuccess()
      nativeToast('PDF prêt au partage', 'success')
    } else if (shareRes === 'downloaded') {
      hapticSuccess()
      nativeToast('PDF enregistré dans vos fichiers', 'success')
    }
  } catch (err) {
    console.error('Erreur génération partage PDF :', err)
    hapticError()
    nativeToast('Impossible de générer le fichier PDF', 'error')
  }
}

export async function downloadPelerinListPDF(params: GeneratePelerinPdfParams): Promise<void> {
  return sharePelerinListPDF(params, 'save')
}

export function generateAndPrintPelerinListPDF({
  items,
  title,
  campagne,
  branding,
  options,
  canViewAmounts = true,
  numberMap,
}: GeneratePelerinPdfParams) {
  // Enregistrement direct dans le téléphone/PC sans partage ni impression
  if (options.deliveryMode === 'save') {
    void sharePelerinListPDF(
      {
        items,
        title,
        campagne,
        branding,
        options,
        canViewAmounts,
        numberMap,
      },
      'save'
    )
    return
  }

  // Partage direct ou repli Capacitor (Android/iOS natif)
  if (options.deliveryMode === 'share' || Capacitor.isNativePlatform()) {
    void sharePelerinListPDF(
      {
        items,
        title,
        campagne,
        branding,
        options,
        canViewAmounts,
        numberMap,
      },
      options.deliveryMode === 'share' ? 'share' : 'save'
    )
    return
  }
  // Règle stricte : si données financières désactivées, AUCUN montant ni statut de paiement !
  const showFinance = Boolean(canViewAmounts && options.includeFinance)
  const showPaymentStatus = Boolean(showFinance && options.includePaymentStatus)

  const datePrint = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const campagneLabel = formatCampagneLabel(campagne)
  const nomAgence = (branding.nom_agence || 'AGENCE DE VOYAGE').trim()
  const logoSrc = branding.logo_url || null

  const normalizedItems = items.map((p) => ({
    ...p,
    devise: normalizeHajjCurrency(p.devise),
    total_paye: Number(p.total_paye || 0),
    prix_package: Number(p.prix_package || 0),
    sur_plateforme_gouv: Boolean(p.sur_plateforme_gouv),
    sur_plateforme_nusuk: Boolean(p.sur_plateforme_nusuk),
  }))

  const totalsByCurrency = groupTotalsByCurrency(normalizedItems, (p) => p.total_paye || 0)
  const activeCurrencies = HAJJ_CURRENCIES.filter((c) =>
    normalizedItems.some((p) => p.devise === c.code)
  )
  const totalPayeResume =
    activeCurrencies.length > 0
      ? activeCurrencies
          .map((c) => formatHajjMoney(totalsByCurrency[c.code], c.code))
          .join(' • ')
      : '0 FCFA'

  const docsCount = normalizedItems.filter((p) => Boolean(p.document_url)).length
  const gouvCount = normalizedItems.filter((p) => p.sur_plateforme_gouv).length
  const nusukCount = normalizedItems.filter((p) => p.sur_plateforme_nusuk).length
  const hasAnyPackagePrice = normalizedItems.some((p) => p.prix_package > 0)

  // Calcul automatique de l'orientation
  let colCount = 2 // # + Pèlerin
  if (options.includePhotos) colCount += 1
  if (options.includePassport) colCount += 1
  if (options.includeBirthDate) colCount += 1
  if (options.includeAgency) colCount += 1
  if (options.includeReference) colCount += 1
  if (options.includeHotels) colCount += 1
  if (options.includeDossierStatus) colCount += 3
  if (showFinance) colCount += hasAnyPackagePrice ? 3 : 1
  if (showPaymentStatus) colCount += 1

  const isLandscape =
    options.orientation === 'landscape' ||
    (options.orientation === 'auto' && colCount >= 7)

  const thStyle = `padding:9px 10px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:#475569;background:#f1f5f9;border-bottom:2px solid #cbd5e1;white-space:nowrap;`
  const tdBase = `padding:${options.includePhotos ? '7px 10px' : '9px 10px'};border-bottom:1px solid #e2e8f0;vertical-align:middle;`

  const headers: string[] = [`<th style="${thStyle}width:34px;text-align:center;">#</th>`]
  if (options.includePhotos) {
    headers.push(`<th style="${thStyle}width:48px;text-align:center;">Photo</th>`)
  }
  headers.push(`<th style="${thStyle}text-align:left;">Pèlerin</th>`)
  if (options.includePassport) {
    headers.push(`<th style="${thStyle}text-align:left;">Passeport</th>`)
  }
  if (options.includeBirthDate) {
    headers.push(`<th style="${thStyle}text-align:center;">Naissance / Sexe</th>`)
  }
  if (options.includeAgency) {
    headers.push(`<th style="${thStyle}text-align:left;">Agence / Associé</th>`)
  }
  if (options.includeReference) {
    headers.push(`<th style="${thStyle}text-align:left;">Référence</th>`)
  }
  if (options.includeHotels) {
    headers.push(`<th style="${thStyle}text-align:left;">Hôtels</th>`)
  }
  if (options.includeDossierStatus) {
    headers.push(`<th style="${thStyle}text-align:center;width:54px;">Dossier</th>`)
    headers.push(`<th style="${thStyle}text-align:center;width:48px;">Gouv</th>`)
    headers.push(`<th style="${thStyle}text-align:center;width:52px;">Nusuk</th>`)
  }
  if (showFinance) {
    if (hasAnyPackagePrice) {
      headers.push(`<th style="${thStyle}text-align:right;">Forfait</th>`)
      headers.push(`<th style="${thStyle}text-align:right;">Payé</th>`)
      headers.push(`<th style="${thStyle}text-align:right;">Reste</th>`)
    } else {
      headers.push(`<th style="${thStyle}text-align:right;">Montant Payé</th>`)
    }
  }
  if (showPaymentStatus) {
    headers.push(`<th style="${thStyle}text-align:center;width:76px;">Statut</th>`)
  }

  const rowsHtml = normalizedItems
    .map((p, i) => {
      const displayNum =
        p.id != null && numberMap?.has(String(p.id))
          ? numberMap.get(String(p.id))
          : i + 1

      const fullName = `${p.prenom || ''} ${p.nom_complet || ''}`.trim().toUpperCase() || '—'
      const initials =
        `${(p.prenom || '?')[0] || ''}${(p.nom_complet || '')[0] || ''}`.toUpperCase() || '?'
      const photoPublicUrl = options.includePhotos ? getPassportPublicUrl(p.photo_url) : null

      const cells: string[] = [
        `<td style="${tdBase}text-align:center;color:#64748b;font-size:11px;font-weight:700;">${escapeHtml(displayNum)}</td>`,
      ]

      if (options.includePhotos) {
        const photoCellContent = photoPublicUrl
          ? `<img src="${escapeHtml(photoPublicUrl)}" alt="" style="width:33px;height:44px;object-fit:cover;object-position:top center;border-radius:6px;border:1px solid #cbd5e1;display:block;margin:0 auto;background:#f8fafc;" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';" />
             <div style="display:none;width:33px;height:44px;border-radius:6px;background:#e2e8f0;color:#475569;font-size:11px;font-weight:800;align-items:center;justify-content:center;margin:0 auto;">${escapeHtml(initials)}</div>`
          : `<div style="width:33px;height:44px;border-radius:6px;background:#eef2ff;border:1px solid #c7d2fe;color:#1e40af;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;margin:0 auto;">${escapeHtml(initials)}</div>`
        cells.push(`<td style="${tdBase}text-align:center;">${photoCellContent}</td>`)
      }

      const phoneSub =
        options.includePhone
          ? `<div style="color:#64748b;font-size:10.5px;margin-top:2px;font-weight:500;">${escapeHtml(p.telephone_pelerin || 'Pas de numéro')}</div>`
          : ''

      cells.push(`
        <td style="${tdBase}">
          <div style="font-weight:800;color:#0f172a;font-size:12px;line-height:1.25;">${escapeHtml(fullName)}</div>
          ${phoneSub}
        </td>
      `)

      if (options.includePassport) {
        const expSub = p.date_expiration
          ? `<div style="color:#64748b;font-size:10px;margin-top:1px;">Exp. ${escapeHtml(formatDateShort(p.date_expiration))}</div>`
          : ''
        cells.push(`
          <td style="${tdBase}">
            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:800;color:#1e293b;font-size:11.5px;letter-spacing:0.03em;">${escapeHtml(p.num_passeport || '—')}</div>
            ${expSub}
          </td>
        `)
      }

      if (options.includeBirthDate) {
        const sexeLabel = p.sexe ? String(p.sexe).toUpperCase() : ''
        cells.push(`
          <td style="${tdBase}text-align:center;font-size:11px;color:#334155;">
            <div style="font-weight:600;">${escapeHtml(formatDateShort(p.date_naissance))}</div>
            ${sexeLabel ? `<div style="font-size:9.5px;font-weight:700;color:#64748b;margin-top:1px;">${escapeHtml(sexeLabel)}</div>` : ''}
          </td>
        `)
      }

      if (options.includeAgency) {
        const agencyName =
          p.agences?.nom_agence || p.agence_ou_personne_associee || '—'
        cells.push(
          `<td style="${tdBase}font-size:11.5px;color:#1e40af;font-weight:700;">${escapeHtml(agencyName)}</td>`
        )
      }

      if (options.includeReference) {
        cells.push(
          `<td style="${tdBase}font-size:11px;color:#334155;font-weight:600;">${escapeHtml(p.reference || '—')}</td>`
        )
      }

      if (options.includeHotels) {
        const hm = p.hotel_mecque ? `Mecque: ${p.hotel_mecque}` : ''
        const hd = p.hotel_medine ? `Médine: ${p.hotel_medine}` : ''
        const hotelTxt = [hm, hd].filter(Boolean).join(' • ') || '—'
        cells.push(
          `<td style="${tdBase}font-size:10.5px;color:#334155;font-weight:600;">${escapeHtml(hotelTxt)}</td>`
        )
      }

      if (options.includeDossierStatus) {
        const docStatus = p.document_url
          ? `<span style="color:#059669;font-weight:900;font-size:13px;">✓</span>`
          : `<span style="color:#d97706;font-weight:900;font-size:13px;">✗</span>`
        const gouvStatus = p.sur_plateforme_gouv
          ? `<span style="color:#2563eb;font-weight:900;font-size:13px;">✓</span>`
          : `<span style="color:#94a3b8;">—</span>`
        const nusukStatus = p.sur_plateforme_nusuk
          ? `<span style="color:#2563eb;font-weight:900;font-size:13px;">✓</span>`
          : `<span style="color:#94a3b8;">—</span>`
        cells.push(`<td style="${tdBase}text-align:center;">${docStatus}</td>`)
        cells.push(`<td style="${tdBase}text-align:center;">${gouvStatus}</td>`)
        cells.push(`<td style="${tdBase}text-align:center;">${nusukStatus}</td>`)
      }

      if (showFinance) {
        const reste = Math.max(0, p.prix_package - p.total_paye)
        if (hasAnyPackagePrice) {
          cells.push(
            `<td style="${tdBase}text-align:right;font-size:11px;font-weight:600;color:#334155;white-space:nowrap;">${p.prix_package > 0 ? escapeHtml(formatHajjMoney(p.prix_package, p.devise)) : '—'}</td>`
          )
          cells.push(
            `<td style="${tdBase}text-align:right;font-size:11.5px;font-weight:800;color:${p.total_paye > 0 ? '#047857' : '#b45309'};white-space:nowrap;">${p.total_paye > 0 ? escapeHtml(formatHajjMoney(p.total_paye, p.devise)) : '—'}</td>`
          )
          cells.push(
            `<td style="${tdBase}text-align:right;font-size:11px;font-weight:700;color:${reste > 0 ? '#b91c1c' : '#047857'};white-space:nowrap;">${p.prix_package > 0 ? escapeHtml(formatHajjMoney(reste, p.devise)) : '—'}</td>`
          )
        } else {
          cells.push(
            `<td style="${tdBase}text-align:right;font-size:11.5px;font-weight:800;color:${p.total_paye > 0 ? '#047857' : '#b45309'};white-space:nowrap;">${p.total_paye > 0 ? escapeHtml(formatHajjMoney(p.total_paye, p.devise)) : '—'}</td>`
          )
        }
      }

      if (showPaymentStatus) {
        const st = getPaymentStatus(p)
        cells.push(
          `<td style="${tdBase}text-align:center;"><span style="background:${st.bg};color:${st.color};padding:3px 8px;border-radius:6px;font-weight:800;font-size:10px;display:inline-block;white-space:nowrap;">${st.label}</span></td>`
        )
      }

      return `<tr style="background:${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">${cells.join('')}</tr>`
    })
    .join('')

  const logoBlock = logoSrc
    ? `<div style="width:72px;height:72px;border-radius:14px;background:#ffffff;padding:6px;display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 4px 12px rgba(15,23,42,0.18);">
         <img src="${escapeHtml(logoSrc)}" alt="Logo agence" style="max-width:100%;max-height:100%;object-fit:contain;display:block;" onerror="this.parentElement.style.display='none';" />
       </div>`
    : ''

  const contactLine = [branding.telephone_agence, branding.adresse_agence]
    .filter(Boolean)
    .join('  •  ')

  const kpiStripItems: string[] = [
    `<div style="display:flex;align-items:center;gap:7px;">
       <div style="width:8px;height:8px;border-radius:50%;background:#1e3a8a;"></div>
       <span style="font-size:11px;color:#64748b;font-weight:600;">Total pèlerins :</span>
       <span style="font-size:12px;font-weight:800;color:#0f172a;">${normalizedItems.length}</span>
     </div>`,
  ]
  if (options.includeDossierStatus) {
    kpiStripItems.push(`
      <div style="display:flex;align-items:center;gap:7px;">
        <div style="width:8px;height:8px;border-radius:50%;background:#059669;"></div>
        <span style="font-size:11px;color:#64748b;font-weight:600;">Dossiers complets :</span>
        <span style="font-size:12px;font-weight:800;color:#0f172a;">${docsCount}/${normalizedItems.length}</span>
      </div>
      <div style="display:flex;align-items:center;gap:7px;">
        <div style="width:8px;height:8px;border-radius:50%;background:#2563eb;"></div>
        <span style="font-size:11px;color:#64748b;font-weight:600;">Gouv :</span>
        <span style="font-size:12px;font-weight:800;color:#0f172a;">${gouvCount}/${normalizedItems.length}</span>
      </div>
      <div style="display:flex;align-items:center;gap:7px;">
        <div style="width:8px;height:8px;border-radius:50%;background:#2563eb;"></div>
        <span style="font-size:11px;color:#64748b;font-weight:600;">Nusuk :</span>
        <span style="font-size:12px;font-weight:800;color:#0f172a;">${nusukCount}/${normalizedItems.length}</span>
      </div>
    `)
  }
  if (showFinance) {
    kpiStripItems.push(`
      <div style="display:flex;align-items:center;gap:7px;margin-left:auto;">
        <div style="width:8px;height:8px;border-radius:50%;background:#059669;"></div>
        <span style="font-size:11px;color:#64748b;font-weight:600;">Total encaissé :</span>
        <span style="font-size:12.5px;font-weight:900;color:#047857;">${escapeHtml(totalPayeResume)}</span>
      </div>
    `)
  }

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(nomAgence)} — ${escapeHtml(title)} (${escapeHtml(campagneLabel)})</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap');
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: #ffffff;
      color: #0f172a;
      font-size: 12.5px;
      line-height: 1.45;
    }
    @page {
      size: A4 ${isLandscape ? 'landscape' : 'portrait'};
      margin: 12mm 10mm 14mm 10mm;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none !important; }
      tr { page-break-inside: avoid; break-inside: avoid; }
    }
    table { border-collapse: collapse; width: 100%; }
    thead { display: table-header-group; }
    tfoot { display: table-footer-group; }
  </style>
</head>
<body>
  <!-- En-tête officiel avec Logo + Grand Nom de l'Agence + Campagne en cours -->
  <div style="background:linear-gradient(135deg,#1e3a8a 0%,#2563eb 100%);color:#ffffff;padding:22px 26px;border-radius:14px 14px 0 0;">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:20px;">
      <div style="display:flex;align-items:center;gap:18px;min-width:0;flex:1;">
        ${logoBlock}
        <div style="min-width:0;">
          <div style="font-size:28px;font-weight:900;letter-spacing:-0.02em;line-height:1.08;text-transform:uppercase;color:#ffffff;">
            ${escapeHtml(nomAgence)}
          </div>
          ${contactLine ? `<div style="font-size:11px;color:#dbeafe;font-weight:600;margin-top:4px;">${escapeHtml(contactLine)}</div>` : ''}
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px;">
            <span style="background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.35);padding:3px 10px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;color:#ffffff;">
              ${escapeHtml(campagneLabel)}
            </span>
            <span style="font-size:14px;font-weight:800;color:#eff6ff;">
              ${escapeHtml(title)}
            </span>
          </div>
        </div>
      </div>

      <div style="text-align:right;flex-shrink:0;">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#bfdbfe;font-weight:700;">Date d'édition</div>
        <div style="font-size:12px;font-weight:800;color:#ffffff;margin-top:2px;text-transform:capitalize;">${escapeHtml(datePrint)}</div>
        <div style="margin-top:8px;background:rgba(15,23,42,0.22);padding:4px 10px;border-radius:8px;font-size:11px;font-weight:800;color:#ffffff;display:inline-block;">
          ${normalizedItems.length} pèlerin(s)
        </div>
      </div>
    </div>
  </div>

  <!-- Bandeau récapitulatif -->
  <div style="background:#f8fafc;border:1px solid #e2e8f0;border-top:none;padding:12px 24px;display:flex;gap:22px;flex-wrap:wrap;align-items:center;border-radius:0 0 10px 10px;">
    ${kpiStripItems.join('')}
  </div>

  <!-- Tableau des pèlerins -->
  <div style="margin-top:16px;">
    <table>
      <thead>
        <tr>${headers.join('')}</tr>
      </thead>
      <tbody>
        ${rowsHtml || `<tr><td colspan="${headers.length}" style="padding:28px;text-align:center;color:#64748b;font-weight:600;">Aucun pèlerin à afficher.</td></tr>`}
      </tbody>
    </table>
  </div>

  <!-- Pied de page -->
  <div style="margin-top:26px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;gap:12px;">
    <div style="font-size:10px;color:#64748b;font-weight:600;">
      ${escapeHtml(nomAgence)} — ${escapeHtml(campagneLabel)}
    </div>
    <div style="font-size:10px;color:#64748b;font-weight:600;">
      Édité le ${escapeHtml(datePrint)} • ${normalizedItems.length} pèlerin(s)
    </div>
  </div>

  <!-- Actions impression -->
  <div class="no-print" style="position:fixed;bottom:22px;right:22px;display:flex;gap:10px;z-index:999;">
    <button
      onclick="window.print()"
      style="background:#2563eb;color:#ffffff;border:none;padding:11px 20px;border-radius:10px;font-size:13px;font-weight:800;cursor:pointer;box-shadow:0 8px 20px rgba(37,99,235,0.32);"
    >
      🖨️ Imprimer / Enregistrer PDF
    </button>
    <button
      onclick="window.close()"
      style="background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;padding:11px 16px;border-radius:10px;font-size:13px;font-weight:700;cursor:pointer;"
    >
      ✕ Fermer
    </button>
  </div>

  <script>
    (function () {
      var imgs = Array.prototype.slice.call(document.images || []);
      var done = false;
      function triggerPrint() {
        if (done) return;
        done = true;
        setTimeout(function () { window.print(); }, 180);
      }
      if (imgs.length === 0) {
        triggerPrint();
        return;
      }
      var remaining = imgs.length;
      function check() {
        remaining--;
        if (remaining <= 0) triggerPrint();
      }
      imgs.forEach(function (img) {
        if (img.complete) {
          check();
        } else {
          img.addEventListener('load', check, { once: true });
          img.addEventListener('error', check, { once: true });
        }
      });
      setTimeout(triggerPrint, 2800);
    })();
  </script>
</body>
</html>`

  const printWindow = window.open('', '_blank', 'width=1240,height=860')
  if (printWindow) {
    printWindow.document.open()
    printWindow.document.write(html)
    printWindow.document.close()
  } else {
    // Repli mobile si popup bloquée : génère directement le PDF partageable
    void sharePelerinListPDF({
      items,
      title,
      campagne,
      branding,
      options,
      canViewAmounts,
      numberMap,
    })
  }
}
