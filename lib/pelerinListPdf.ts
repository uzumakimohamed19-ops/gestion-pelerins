import { getPassportPublicUrl } from '@/lib/hajjPassport'
import {
  HAJJ_CURRENCIES,
  formatHajjMoney,
  groupTotalsByCurrency,
  normalizeHajjCurrency,
  type HajjCurrency,
} from '@/lib/hajjCurrency'
import { supabase } from '@/lib/supabase'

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

export function generateAndPrintPelerinListPDF({
  items,
  title,
  campagne,
  branding,
  options,
  canViewAmounts = true,
  numberMap,
}: GeneratePelerinPdfParams) {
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
  }
}
