'use client'
import { useEffect, useState, useMemo, type ElementType } from 'react'
import { useQuery } from '@powersync/react'
import { useYear } from '@/lib/YearContext'
import { useWorkProfile } from '@/lib/ProfileContext'
import Header from '@/components/Header'
import {
  Users, FileCheck, FileWarning, ArrowRight, Wallet,
  ShieldCheck, Globe, X, TrendingUp, AlertCircle,
  Download, Search, UserPlus, AlertTriangle, Filter, ChevronRight, FileSpreadsheet, Building2,
  Eye, EyeOff, FileText, Calendar, CheckCircle2
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { YearSelector } from '@/components/YearSelector'
import { HajjCurrencyTabs } from '@/components/HajjCurrencySelector'
import {
  HAJJ_CURRENCIES,
  HAJJ_CURRENCY_MAP,
  countByCurrency,
  formatHajjMoney,
  getHajjCurrencySymbol,
  groupTotalsByCurrency,
  normalizeHajjCurrency,
  type HajjCurrency,
  type HajjCurrencyFilter,
} from '@/lib/hajjCurrency'
import { get, set } from 'idb-keyval'
import dynamic from 'next/dynamic'
import {
  generateAndPrintPelerinListPDF,
  type PelerinPdfOptions,
} from '@/lib/pelerinListPdf'
import { useAgencyBranding } from '@/lib/useAgencyBranding'
import { getPassportPublicUrl } from '@/lib/hajjPassport'
import { useHajjAmountPrivacy } from '@/lib/hajjAmountPrivacy'
import AmountPrivacyPinModal from '@/components/hajj/AmountPrivacyPinModal'
import MobilePullToRefresh from '@/components/MobilePullToRefresh'
import { updateAppIconBadge } from '@/lib/nativeAppBadge'
import { hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import {
  NativeSheetGrabber,
  useNativeSheetSwipe,
} from '@/components/ui/NativeBottomSheet'
import { ArchitecturalEmptyState } from '@/components/ui/ArchitecturalEmptyState'
import { openDesktopCommandPalette } from '@/components/hajj/DesktopCommandPalette'

const PelerinPdfModal = dynamic(
  () => import('@/components/hajj/PelerinPdfModal').then((m) => m.PelerinPdfModal),
  { ssr: false }
)
const MobileQuickSearchModal = dynamic(
  () => import('@/components/hajj/MobileQuickSearchModal'),
  { ssr: false }
)

type Pelerin = {
  id?: string | number
  prenom?: string
  nom_complet?: string
  num_passeport?: string | null
  date_naissance?: string | null
  date_expiration?: string | null
  sexe?: string | null
  reference?: string | null
  telephone_pelerin?: string
  agence_ou_personne_associee?: string | null
  agences?: { nom_agence?: string }
  document_url?: string | null
  photo_url?: string | null
  sur_plateforme_gouv?: boolean
  sur_plateforme_nusuk?: boolean
  prix_package?: number
  total_paye?: number
  devise: HajjCurrency
  campagne?: string | number | null
  hotel_mecque?: string | null
  hotel_medine?: string | null
}

type TileCard = {
  label: string
  value: number | string
  icon: ElementType<{ size?: number; className?: string }>
  light: string
  textColor: string
  borderColor: string
  subtext?: string
  progress?: number
  progressColor?: string
  tag?: string
  bgMobile?: string
}

type AlertType = 'amber' | 'blue'

type AlertItem = {
  type: AlertType
  msg: string
  filter: string
}

type ModalState = {
  items: Pelerin[]
  title: string
  card?: TileCard
} | null

// ─── Avatar miniature Pèlerin (photo réelle + initiales de secours) ──────────
function PelerinThumb({ p, size = 'md' }: { p: Pelerin; size?: 'sm' | 'md' }) {
  const photoUrl = p.photo_url ? getPassportPublicUrl(p.photo_url) : null
  const initials = `${(p.prenom || '?')[0] || ''}${(p.nom_complet || '')[0] || ''}`.toUpperCase()
  const dim = size === 'sm' ? 'w-9 h-9 rounded-full' : 'w-10 h-10 rounded-full'
  return (
    <div className={`${dim} bg-slate-100 border border-slate-200/80 text-slate-700 flex items-center justify-center text-xs font-black shrink-0 overflow-hidden`}>
      {photoUrl ? (
        <img src={photoUrl} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover object-top" />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  )
}

// ─── Stat Card PC — Sobre, monochrome ardoise + bleu signature ───────────────
function Tile({ card, loading, onClick }: { card: TileCard; loading: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="text-left rounded-2xl p-4 dashboard-tile bg-white border border-slate-200/80 shadow-xs hover:border-blue-300/80 hover:shadow-sm transition-all duration-150 flex flex-col justify-between w-full min-h-[120px] cursor-pointer"
    >
      <div className="flex items-start justify-between w-full mb-3">
        <div className={`p-2 rounded-xl ${card.light} border border-slate-200/60`}>
          <card.icon size={17} className={card.textColor} />
        </div>
        {card.tag && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider bg-slate-100 text-slate-600">
            {card.tag}
          </span>
        )}
      </div>

      <div className="min-w-0 w-full">
        {loading ? (
          <div className="h-7 w-24 bg-slate-100 rounded-lg mb-1.5" />
        ) : (
          <p className="text-[24px] font-black text-slate-900 leading-tight tabular-nums tracking-tight mb-1 truncate">
            {card.value}
          </p>
        )}
        <p className="text-[11px] text-slate-500 font-bold tracking-wider uppercase truncate">
          {card.label}
        </p>
      </div>

      {card.subtext && !loading && (
        <p className="text-[11px] font-semibold mt-2 text-slate-500 truncate">
          {card.subtext}
        </p>
      )}

      {card.progress != null && !loading && (
        <Bar value={card.progress} color={card.progressColor ?? 'bg-blue-600'} />
      )}
    </button>
  )
}

// ─── Barre de progression statique ───────────────────────────────────────────
function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="mt-2.5 h-1.5 bg-slate-100 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full ${color}`}
        style={{ width: `${value}%` }}
      />
    </div>
  )
}

// ─── Alertes latérales PC — Surfaces blanches sobres + point discret ─────────
const alertConfig = {
  amber: {
    dot: 'bg-amber-500',
    border: 'border-slate-200/80',
    bg: 'bg-white',
    hoverBg: 'hover:bg-slate-50',
    text: 'text-slate-700',
    icon: 'text-slate-400',
  },
  blue: {
    dot: 'bg-blue-600',
    border: 'border-slate-200/80',
    bg: 'bg-white',
    hoverBg: 'hover:bg-slate-50',
    text: 'text-slate-700',
    icon: 'text-slate-400',
  },
}

function AlertPill({ alert, onClick }: { alert: AlertItem; onClick: () => void }) {
  const s = alertConfig[alert.type] ?? alertConfig.amber
  return (
    <button
      onClick={onClick}
      className={`
        w-full text-left flex items-center gap-3 px-3.5 py-3 rounded-xl
        border ${s.border} ${s.bg} ${s.hoverBg}
        transition-colors duration-150 group
      `}
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${s.dot}`} />
      <p className={`text-xs font-bold ${s.text} leading-snug flex-1 min-w-0 truncate`}>
        {alert.msg}
      </p>
      <ChevronRight
        size={14}
        className={`${s.icon} shrink-0`}
      />
    </button>
  )
}

// ─── Dashboard Principal ─────────────────────────────────────────────────────
export default function Dashboard() {
  const router = useRouter()
  const { selectedYear, setSelectedYear, availableYears } = useYear()
  const { canViewAmounts } = useWorkProfile()

  const [stats, setStats] = useState({
    total: 0, avecDoc: 0, sansDoc: 0,
    totalGouv: 0, totalNusuk: 0,
    avecPaiement: 0, sansPaiement: 0,
    tauxCompletion: 0, montantMoyen: 0,
    tauxGouv: 0, tauxNusuk: 0, tauxPaiement: 0,
    eligiblesNusuk: 0
  })
  const [recettes, setRecettes] = useState(0)
  const [selectedDevise, setSelectedDevise] = useState<HajjCurrencyFilter>('ALL')
  const [loading, setLoading] = useState(true)
  const [allData, setAllData] = useState<Pelerin[]>([])
  const [agences, setAgences] = useState<string[]>([])
  const [modal, setModal] = useState<ModalState>(null)
  useRegisterBackOverlay(Boolean(modal), () => setModal(null))
  useLockBodyScroll(Boolean(modal))
  const [searchQuery, setSearchQuery] = useState('')
  const [agenceFilter, setAgenceFilter] = useState('all')
  const [activeTab, setActiveTab] = useState('all')
  const [nusukPaymentFilter, setNusukPaymentFilter] = useState('all')
  const { amountsVisible, revealAmounts, hideAmounts } = useHajjAmountPrivacy()
  const [amountPinOpen, setAmountPinOpen] = useState(false)
  const financialVisible = canViewAmounts && amountsVisible
  const handleToggleAmounts = () => {
    hapticTap()
    if (financialVisible) {
      hideAmounts()
    } else {
      setAmountPinOpen(true)
    }
  }
  const [pdfConfirmOpen, setPdfConfirmOpen] = useState(false)
  const [pdfExportTarget, setPdfExportTarget] = useState<{ items: Pelerin[]; title: string } | null>(null)
  const [quickSearchOpen, setQuickSearchOpen] = useState(false)
  const [nomAgence, setNomAgence] = useState('')
  const agencyBranding = useAgencyBranding(nomAgence)
  const {
    sheetRef: kpiSheetRef,
    backdropRef: kpiBackdropRef,
    grabberRef: kpiGrabberRef,
    closeWithAnimation: closeKpiSheet,
    swipeHandlers: kpiSwipeHandlers,
  } = useNativeSheetSwipe({
    open: Boolean(modal),
    onClose: () => setModal(null),
  })
  const dateDuJour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  // Pastille numérique sur l'icône d'accueil (dossiers sans document en attente)
  useEffect(() => {
    if (loading) return
    updateAppIconBadge(stats.sansDoc)
  }, [loading, stats.sansDoc])

  const { data: rawPelerins, isLoading: powerSyncLoading } = useQuery<any>(`
    SELECT p.*, a.nom_agence AS agence_nom_agence
    FROM pelerins p
    LEFT JOIN agences a ON p.agence_id = a.id
    ORDER BY p.created_at DESC
  `)

  const powerSyncPelerins = useMemo<Pelerin[]>(() => (rawPelerins ?? []).map((p: any) => ({
    ...p,
    prix_package: Number(p.prix_package || 0),
    total_paye: Number(p.total_paye || 0),
    devise: normalizeHajjCurrency(p.devise),
    sur_plateforme_gouv: Boolean(p.sur_plateforme_gouv),
    sur_plateforme_nusuk: Boolean(p.sur_plateforme_nusuk),
    agences: p.agence_nom_agence ? { nom_agence: p.agence_nom_agence } : undefined,
  })), [rawPelerins])

  const yearPelerins = useMemo(
    () => selectedYear === 'all' ? powerSyncPelerins : powerSyncPelerins.filter(p => p.campagne?.toString() === String(selectedYear)),
    [powerSyncPelerins, selectedYear]
  )
  const deviseCounts = useMemo(() => countByCurrency(yearPelerins), [yearPelerins])
  const recettesByCurrency = useMemo(() => groupTotalsByCurrency(allData, p => p.total_paye || 0), [allData])
  const activeCurrenciesInView = useMemo(
    () => HAJJ_CURRENCIES.filter(c => allData.some(p => p.devise === c.code)),
    [allData]
  )
  const singleActiveCurrency: HajjCurrency | null = selectedDevise !== 'ALL'
    ? selectedDevise
    : (activeCurrenciesInView.length === 1 ? activeCurrenciesInView[0].code : null)

  function processStats(data: Pelerin[]) {
    const yearFiltered = selectedYear === 'all' ? data : data.filter(p => p.campagne?.toString() === String(selectedYear))
    const filteredData = selectedDevise === 'ALL' ? yearFiltered : yearFiltered.filter(p => p.devise === selectedDevise)
    const total = filteredData.length
    const avec = filteredData.filter(p => p.document_url).length
    const totalGouv = filteredData.filter(p => p.sur_plateforme_gouv).length
    const totalNusuk = filteredData.filter(p => p.sur_plateforme_nusuk).length
    const avecPaiement = filteredData.filter(p => (p.total_paye ?? 0) > 0).length
    const sansPaiement = total - avecPaiement
    const totalRecettes = filteredData.reduce((acc, curr) => acc + (curr.total_paye || 0), 0)
    const pct = (n: number) => total > 0 ? Math.round((n / total) * 100) : 0

    const eligiblesNusuk = filteredData.filter(p => p.sur_plateforme_gouv && p.document_url).length

    setStats({
      total, avecDoc: avec, sansDoc: total - avec,
      totalGouv, totalNusuk, avecPaiement, sansPaiement,
      tauxCompletion: pct(avec),
      montantMoyen: avecPaiement > 0 ? Math.round(totalRecettes / avecPaiement) : 0,
      tauxGouv: pct(totalGouv), tauxNusuk: pct(totalNusuk), tauxPaiement: pct(avecPaiement),
      eligiblesNusuk
    })
    setRecettes(totalRecettes)
    setAllData(filteredData)

    const listAgences = [...new Set(filteredData.map(p => p.agences?.nom_agence).filter((x): x is string => Boolean(x)))].sort()
    setAgences(listAgences)

    if (yearFiltered[0]?.agences?.nom_agence) {
      setNomAgence(yearFiltered[0].agences.nom_agence)
    }
  }

  useEffect(() => {
    setLoading(powerSyncLoading)
    if (!powerSyncLoading) processStats(powerSyncPelerins)
  }, [powerSyncLoading, powerSyncPelerins, selectedYear, selectedDevise])

  const alerts = useMemo(() => {
    if (!allData.length) return []
    const list: AlertItem[] = []
    if (stats.sansDoc > 0)
      list.push({ type: 'amber', msg: `${stats.sansDoc} dossier(s) sans documents joints`, filter: 'Dossiers Incomplets' })
    if (stats.sansPaiement > 0)
      list.push({ type: 'amber', msg: `${stats.sansPaiement} pèlerin(s) sans aucun versement`, filter: 'En Attente' })
    if (stats.total - stats.totalNusuk > 0)
      list.push({ type: 'blue', msg: `${stats.total - stats.totalNusuk} pèlerin(s) non inscrits sur Nusuk`, filter: 'Portail Nusuk' })
    if (stats.total - stats.totalGouv > 0)
      list.push({ type: 'blue', msg: `${stats.total - stats.totalGouv} pèlerin(s) manquants sur Plateforme Gouv`, filter: 'Plateforme Gouv' })
    return list
  }, [stats, allData])

  function openModal(label: string, card?: TileCard) {
    const map: Record<string, { items: Pelerin[]; title: string }> = {
      'Total inscrits':     { items: allData, title: 'Tous les pèlerins' },
      'Dossiers complets':  { items: allData.filter(p => p.document_url), title: 'Dossiers complets' },
      'Dossiers incomplets':{ items: allData.filter(p => !p.document_url), title: 'Dossiers incomplets' },
      'Dossiers Incomplets':{ items: allData.filter(p => !p.document_url), title: 'Dossiers incomplets' },
      'Plateforme Gouv':    { items: allData.filter(p => p.sur_plateforme_gouv), title: 'Inscrits — Plateforme Gouv' },
      'Portail Nusuk':      { items: allData.filter(p => p.sur_plateforme_nusuk), title: 'Inscrits — Portail Nusuk' },
      'Encaissé Global':    { items: allData.filter(p => (p.total_paye ?? 0) > 0), title: 'Pèlerins ayant payé' },
      'Versements Reçus':   { items: allData.filter(p => (p.total_paye ?? 0) > 0), title: 'Pèlerins ayant payé' },
      'En attente paiement': { items: allData.filter(p => (p.total_paye ?? 0) === 0), title: 'En attente de paiement' },
      'En Attente':         { items: allData.filter(p => (p.total_paye ?? 0) === 0), title: 'En attente de paiement' },
      'Éligibles Nusuk':    { items: allData.filter(p => p.sur_plateforme_gouv && p.document_url), title: 'Pèlerins éligibles à l\'inscription Nusuk' },
    }
    const state = label.startsWith('Encaissé')
      ? map['Encaissé Global']
      : (map[label] || { items: allData, title: label })
    hapticTap()
    setModal({ ...state, card })
    setSearchQuery(''); setAgenceFilter('all'); setActiveTab('all'); setNusukPaymentFilter('all')
  }

  function triggerPdfExport(items: Pelerin[], title: string) {
    setPdfExportTarget({ items, title })
    setPdfConfirmOpen(true)
  }

  function handlePdfConfirm(options: PelerinPdfOptions) {
    setPdfConfirmOpen(false)
    if (!pdfExportTarget) return
    generateAndPrintPelerinListPDF({
      items: pdfExportTarget.items,
      title: pdfExportTarget.title,
      campagne: selectedYear,
      branding: agencyBranding,
      options,
      canViewAmounts,
    })
    setPdfExportTarget(null)
  }

  const filteredItems = useMemo(() => {
    if (!modal) return []
    return modal.items.filter(p => {
      const matchSearch = `${p.prenom} ${p.nom_complet}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.telephone_pelerin && p.telephone_pelerin.includes(searchQuery))
      const matchAgence = agenceFilter === 'all' || p.agences?.nom_agence === agenceFilter
      const matchTab =
        activeTab === 'all' ? true :
        activeTab === 'avec_doc' ? !!p.document_url :
        activeTab === 'sans_doc' ? !p.document_url :
        activeTab === 'paye' ? (p.total_paye ?? 0) > 0 :
        activeTab === 'non_paye' ? (p.total_paye ?? 0) === 0 : true

      const matchNusukPayment =
        nusukPaymentFilter === 'all' ? true :
        nusukPaymentFilter === 'full' ? (p.total_paye ?? 0) > 0 :
        nusukPaymentFilter === 'partial' ? (p.total_paye ?? 0) > 0 :
        nusukPaymentFilter === 'none' ? (p.total_paye ?? 0) === 0 : true

      return matchSearch && matchAgence && matchTab && matchNusukPayment
    })
  }, [modal, searchQuery, agenceFilter, activeTab, nusukPaymentFilter])

  async function exportToExcel(items: Pelerin[], filename: string) {
    try {
      const XLSX = await import('xlsx')
      const cleanRows = items.map((p) => ({
        'Prénom': p.prenom || '',
        'Nom Complet': p.nom_complet || '',
        'Téléphone': p.telephone_pelerin || '',
        'Agence Associée': p.agences?.nom_agence || 'Non spécifiée',
        ...(canViewAmounts ? { 'Devise': p.devise, 'Montant Payé': p.total_paye || 0 } : {}),
        'Dossier Fourni': p.document_url ? 'Oui' : 'Non',
        'Inscrit Gouv': p.sur_plateforme_gouv ? 'Oui' : 'Non',
        'Inscrit Nusuk': p.sur_plateforme_nusuk ? 'Oui' : 'Non'
      }))

      const worksheet = XLSX.utils.json_to_sheet(cleanRows)
      const workbook = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Pèlerins')
      worksheet['!cols'] = canViewAmounts
        ? [{ wch: 18 }, { wch: 25 }, { wch: 16 }, { wch: 22 }, { wch: 10 }, { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 15 }]
        : [{ wch: 18 }, { wch: 25 }, { wch: 16 }, { wch: 22 }, { wch: 15 }, { wch: 15 }, { wch: 15 }]
      const suffixDevise = selectedDevise === 'ALL' ? 'ToutesDevises' : selectedDevise
      XLSX.writeFile(workbook, `${filename.replace(/\s/g, '_')}_${suffixDevise}_${new Date().toISOString().split('T')[0]}.xlsx`)
    } catch (err) {
      console.error("Erreur durant l'export Excel:", err)
    }
  }

  const derniersPelerins = allData.slice(-5).reverse()

  const pelerinsEligiblesNusuk = useMemo(() => {
    return allData.filter(p => p.sur_plateforme_gouv && p.document_url)
  }, [allData])

  const pelerinsEligiblesFiltrés = useMemo(() => {
    return pelerinsEligiblesNusuk.filter(p => {
      if (nusukPaymentFilter === 'full') return (p.total_paye ?? 0) > 0
      if (nusukPaymentFilter === 'partial') return (p.total_paye ?? 0) > 0
      if (nusukPaymentFilter === 'none') return (p.total_paye ?? 0) === 0
      return true
    })
  }, [pelerinsEligiblesNusuk, nusukPaymentFilter])

  // ─── PALETTE SOBRE MULTINATIONALE : Blanc / Ardoise + 1 accent Bleu #2563EB
  const mainCards = [
    {
      label: 'Total inscrits', value: stats.total, icon: Users,
      light: 'bg-blue-50', textColor: 'text-blue-600', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', progress: 100, progressColor: 'bg-blue-600'
    },
    {
      label: 'Dossiers complets', value: stats.avecDoc, icon: FileCheck,
      light: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', subtext: `${stats.tauxCompletion}% Validés`,
      progress: stats.tauxCompletion, progressColor: 'bg-blue-600'
    },
    {
      label: 'Dossiers incomplets', value: stats.sansDoc, icon: FileWarning,
      light: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', subtext: `${100 - stats.tauxCompletion}% Restants`,
      progress: 100 - stats.tauxCompletion, progressColor: 'bg-slate-400'
    },
    {
      label: 'Plateforme Gouv', value: stats.totalGouv, icon: ShieldCheck,
      light: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', subtext: `${stats.tauxGouv}% Synchro`,
      progress: stats.tauxGouv, progressColor: 'bg-blue-600'
    },
    {
      label: 'Portail Nusuk', value: stats.totalNusuk, icon: Globe,
      light: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', subtext: `${stats.tauxNusuk}% Synchro`,
      progress: stats.tauxNusuk, progressColor: 'bg-blue-600'
    },
    {
      label: singleActiveCurrency ? `Encaissé (${getHajjCurrencySymbol(singleActiveCurrency)})` : 'Encaissé Global',
      value: !financialVisible
        ? '••••••'
        : singleActiveCurrency
          ? formatHajjMoney(recettesByCurrency[singleActiveCurrency], singleActiveCurrency)
          : activeCurrenciesInView.length > 0
            ? activeCurrenciesInView.map(c => formatHajjMoney(recettesByCurrency[c.code], c.code, { compact: true })).join(' · ')
            : '0 FCFA',
      icon: Wallet,
      light: 'bg-blue-50', textColor: 'text-blue-600', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900',
      subtext: singleActiveCurrency
        ? `Moy: ${financialVisible ? formatHajjMoney(stats.montantMoyen, singleActiveCurrency, { compact: true }) : '••••••'}`
        : 'Totaux séparés par devise',
      tag: singleActiveCurrency ? singleActiveCurrency : 'Multi-devises'
    },
    {
      label: 'Versements Reçus', value: stats.avecPaiement, icon: TrendingUp,
      light: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', subtext: `${stats.tauxPaiement}% à jour`,
      progress: stats.tauxPaiement, progressColor: 'bg-blue-600', tag: 'Finance'
    },
    {
      label: 'En attente paiement', value: stats.sansPaiement, icon: AlertCircle,
      light: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', subtext: `${100 - stats.tauxPaiement}% Restant`,
      progress: 100 - stats.tauxPaiement, progressColor: 'bg-slate-400', tag: 'Attente'
    },
    {
      label: 'Éligibles Nusuk', value: stats.eligiblesNusuk, icon: CheckCircle2,
      light: 'bg-slate-100', textColor: 'text-slate-700', borderColor: 'border-slate-200/80',
      bgMobile: 'bg-white border-slate-200/80 text-slate-900', subtext: `Prêts à inscrire`,
      progress: stats.total > 0 ? Math.round((stats.eligiblesNusuk / stats.total) * 100) : 0, progressColor: 'bg-blue-600', tag: 'Nusuk'
    },
  ]

  return (
    <div className="w-full min-h-screen bg-slate-50 select-none">
      <MobilePullToRefresh
        onRefresh={async () => {
          router.refresh()
          await new Promise((r) => setTimeout(r, 350))
        }}
        label="Actualisation du tableau de bord..."
      />
      <PelerinPdfModal
        isOpen={pdfConfirmOpen}
        onClose={() => { setPdfConfirmOpen(false); setPdfExportTarget(null) }}
        onConfirm={handlePdfConfirm}
        title={pdfExportTarget?.title || ''}
        count={pdfExportTarget?.items.length || 0}
        campagneLabel={selectedYear === 'all' ? 'Toutes les campagnes' : `Campagne Hajj ${selectedYear}`}
        nomAgence={agencyBranding.nom_agence}
        canViewAmounts={canViewAmounts}
      />

      <MobileQuickSearchModal
        open={quickSearchOpen}
        onClose={() => setQuickSearchOpen(false)}
        pelerins={allData}
        canViewAmounts={canViewAmounts}
      />

      {/* 📱 ───────────────────────────────────────────────────────────────────
          AFFICHAGE MOBILE ORIGINAL (Proposition 1 — Bancaire / Revolut + SVG Kaaba)
          ────────────────────────────────────────────────────────────────────── */}
      <div className="block md:hidden pb-10">
        <div
          className="bg-gradient-to-b from-[#2563EB] to-[#1D4ED8] text-white px-5 pb-14 rounded-b-[2.5rem] shadow-[0_14px_34px_-12px_rgba(37,99,235,0.38)] relative overflow-hidden"
          style={{
            marginTop: 'calc(env(safe-area-inset-top) * -1)',
            paddingTop: 'calc(1.75rem + env(safe-area-inset-top))',
          }}
        >
          {/* Filigrane architectural discret de la Kaaba (SVG vectoriel sur mesure) */}
          <svg
            viewBox="0 0 220 220"
            fill="none"
            aria-hidden="true"
            className="absolute -right-4 -bottom-5 w-[206px] h-[206px] text-white opacity-[0.11] pointer-events-none select-none"
          >
            {/* Arc discret du Hijr Ismail (Hatim) */}
            <path
              d="M34 156 C20 144, 24 126, 44 120"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="3 4"
            />
            {/* Socle fin (Shadherwan) */}
            <path
              d="M44 166 L112 198 L184 164"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.7"
            />
            {/* Toit isométrique de la Kaaba */}
            <path
              d="M112 34 L178 66 L112 98 L46 66 Z"
              fill="currentColor"
              fillOpacity="0.16"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Paroi gauche (face nord-ouest) */}
            <path
              d="M46 66 L112 98 L112 192 L46 160 Z"
              fill="currentColor"
              fillOpacity="0.10"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Paroi droite (face principale avec Bab al-Kaaba) */}
            <path
              d="M112 98 L178 66 L178 160 L112 192 Z"
              fill="currentColor"
              fillOpacity="0.22"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Bandeau supérieur de la Kiswah (Hizam) — double filet architectural */}
            <path
              d="M46 86 L112 118 L178 86"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M46 98 L112 130 L178 98"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            {/* Motifs fins calligraphiques sur la ceinture Hizam */}
            <path
              d="M58 95 L74 103 M84 108 L100 116 M124 116 L140 108 M150 103 L166 95"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.85"
            />
            {/* Bab al-Kaaba (porte surélevée sur la face droite) */}
            <path
              d="M134 128 L154 118 L154 159 L134 169 Z"
              fill="currentColor"
              fillOpacity="0.28"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M144 123 L144 164"
              stroke="currentColor"
              strokeWidth="1.4"
              opacity="0.8"
            />
            {/* Angle Hajar al-Aswad (coin central) */}
            <circle cx="112" cy="156" r="3.2" fill="currentColor" opacity="0.9" />
          </svg>

          {/* Ligne 1 : Identité agence + date discrète | Loupe + Ajouter */}
          <div className="flex items-center justify-between gap-2.5 relative z-10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center font-black text-xs text-white overflow-hidden shrink-0">
                {agencyBranding.logo_url ? (
                  <img
                    src={agencyBranding.logo_url}
                    alt={nomAgence}
                    className="w-full h-full object-contain bg-white p-1"
                  />
                ) : (
                  <span>{nomAgence[0]?.toUpperCase() || 'A'}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black tracking-wide uppercase text-white truncate leading-tight">
                  {nomAgence}
                </p>
                <p className="text-[11px] font-medium text-blue-100/85 capitalize truncate mt-0.5 leading-tight">
                  {dateDuJour}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setQuickSearchOpen(true)
                }}
                aria-label="Recherche rapide"
                className="w-8 h-8 rounded-full bg-white/15 border border-white/20 text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
              >
                <Search size={14} />
              </button>
              <Link
                href="/hajj/ajouter-pelerin"
                onTouchStart={() => router.prefetch('/hajj/ajouter-pelerin')}
                className="bg-white text-blue-700 dark:!bg-[#0E1014] dark:!text-[#F1F5F9] dark:border dark:border-white/15 h-8 px-3 rounded-full font-extrabold text-[11px] flex items-center gap-1 shadow-xs dark:shadow-none active:scale-95 transition-transform shrink-0"
              >
                <UserPlus size={12} />
                <span>Ajouter</span>
              </Link>
            </div>
          </div>

          {/* Ligne 2 : Bloc Montant pleine largeur — l'œil reste fixe sur la ligne du libellé */}
          <div className="mt-8 relative z-10">
            <div className="flex items-center gap-2">
              <p className="text-[10.5px] text-blue-100/90 font-bold tracking-[0.08em] uppercase">
                {singleActiveCurrency
                  ? `Encaissé · ${HAJJ_CURRENCY_MAP[singleActiveCurrency].label}`
                  : 'Encaissé par devise'}
              </p>
              {canViewAmounts && (
                <button
                  type="button"
                  onClick={handleToggleAmounts}
                  aria-label={financialVisible ? 'Masquer les montants' : 'Afficher les montants'}
                  className="w-6 h-6 rounded-full bg-white/15 border border-white/20 active:scale-90 transition-transform flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {financialVisible ? (
                    <EyeOff size={12} className="text-blue-50" />
                  ) : (
                    <Eye size={12} className="text-blue-50" />
                  )}
                </button>
              )}
            </div>

            <div className="mt-1.5">
              {loading ? (
                <span className="text-[28px] font-black tracking-tight tabular-nums leading-none">---</span>
              ) : !financialVisible ? (
                <span className="text-[28px] font-black tracking-widest tabular-nums leading-none">•••••••</span>
              ) : singleActiveCurrency ? (
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[28px] font-black tracking-tight tabular-nums leading-none whitespace-nowrap">
                    {recettesByCurrency[singleActiveCurrency].toLocaleString('fr-FR')}
                  </span>
                  <span className="text-xs font-extrabold text-blue-200 whitespace-nowrap">
                    {getHajjCurrencySymbol(singleActiveCurrency)}
                  </span>
                </div>
              ) : (
                (() => {
                  const list = activeCurrenciesInView.length > 0 ? activeCurrenciesInView : [HAJJ_CURRENCY_MAP.FCFA]
                  const primary = list[0]
                  const others = list.slice(1)
                  return (
                    <div className="space-y-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[28px] font-black tracking-tight tabular-nums leading-none whitespace-nowrap">
                          {recettesByCurrency[primary.code].toLocaleString('fr-FR')}
                        </span>
                        <span className="text-xs font-extrabold text-blue-200 whitespace-nowrap">
                          {primary.symbol}
                        </span>
                      </div>
                      {others.length > 0 && (
                        <div className="flex items-center gap-2 flex-wrap">
                          {others.map((cur) => (
                            <span
                              key={cur.code}
                              className="inline-flex items-baseline gap-1 px-2.5 py-1 rounded-full bg-white/12 border border-white/15 text-xs font-black tabular-nums text-white"
                            >
                              <span>{recettesByCurrency[cur.code].toLocaleString('fr-FR')}</span>
                              <span className="text-[10px] font-bold text-blue-200">{cur.symbol}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })()
              )}
            </div>
          </div>
        </div>

        <div className="px-4 mt-6 space-y-6">
          <div className="px-1 space-y-2.5">
            <YearSelector />
            <HajjCurrencyTabs
              value={selectedDevise}
              onChange={setSelectedDevise}
              includeAll
              counts={deviseCounts}
              totalCount={yearPelerins.length}
              size="sm"
              className="w-full justify-between"
            />
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-1">Indicateurs clés</p>
            <div className="flex overflow-x-auto gap-3 pb-3 pt-1 px-1 scrollbar-none snap-x snap-mandatory">
              {mainCards.map((card, i) => (
                <div key={i} className="w-[155px] shrink-0 snap-start">
                  <button
                    onClick={() => !loading && openModal(card.label)}
                    disabled={loading}
                    className={`w-full text-left border rounded-2xl p-4 shadow-sm active:scale-[0.97] transition-transform flex flex-col justify-between h-[125px] ${card.bgMobile}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className={`p-2 rounded-xl ${card.light} border border-slate-200/60`}>
                        <card.icon size={16} className={card.textColor} />
                      </div>
                    </div>
                    <div className="mt-2 w-full min-w-0">
                      <p className="text-lg font-black tracking-tight leading-none truncate tabular-nums">
                        {card.value}
                      </p>
                      <p className="text-[9px] opacity-70 font-bold uppercase tracking-wide truncate mt-1">
                        {card.label}
                      </p>
                    </div>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {!loading && alerts.length > 0 && (
            <div className="space-y-2">
              <div className="flex overflow-x-auto gap-2 pb-2 px-1 scrollbar-none snap-x">
                {alerts.map((a, i) => (
                  <div key={i} className="w-[290px] shrink-0 snap-start">
                    <button
                      onClick={() => openModal(a.filter)}
                      className="w-full text-left flex items-center gap-3 p-3.5 rounded-2xl shadow-2xs border bg-white border-slate-200/80 text-slate-800"
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${a.type === 'amber' ? 'bg-amber-500' : 'bg-blue-600'}`} />
                      <p className="text-xs font-semibold leading-snug flex-1 truncate">{a.msg}</p>
                      <ChevronRight size={14} className="text-slate-400 shrink-0" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && (
            <div className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm space-y-4">
              <p className="text-[10px] text-slate-400 font-medium uppercase tracking-wider">Conformité et synchronisation</p>
              <div className="space-y-3.5">
                {[
                  { label: 'Dossiers justificatifs', pct: stats.tauxCompletion, color: 'bg-blue-600' },
                  { label: 'Paiements encaissés', pct: stats.tauxPaiement, color: 'bg-blue-600' },
                  { label: 'Validations Gouv', pct: stats.tauxGouv, color: 'bg-slate-800' },
                  { label: 'Inscriptions Nusuk', pct: stats.tauxNusuk, color: 'bg-blue-600' },
                ].map((r, i) => (
                  <div key={i} className="space-y-1">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="text-slate-600 font-medium">{r.label}</span>
                      <span className="font-black text-slate-900">{r.pct}%</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${r.color}`} style={{ width: `${r.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {derniersPelerins.length > 0 && (
            <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Derniers pèlerins</p>
                <Link href="/hajj/liste-pelerins" className="text-[11px] text-blue-600 font-bold flex items-center gap-0.5">
                  Voir tout
                </Link>
              </div>
              <ul className="divide-y divide-slate-100">
                {derniersPelerins.slice(0, 4).map((p, i) => (
                  <li key={p.id || i}>
                    <Link
                      href={`/hajj/pelerin?id=${p.id}`}
                      onTouchStart={() => p.id && router.prefetch(`/hajj/pelerin?id=${p.id}`)}
                      className="px-4 py-3 flex items-center justify-between gap-3 active:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <PelerinThumb p={p} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 truncate">{p.prenom} {p.nom_complet}</p>
                          <p className="text-[10.5px] text-slate-400 truncate">{p.agences?.nom_agence || 'Direct'}</p>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {(p.total_paye ?? 0) > 0 ? (
                          <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">Payé</span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">Attente</span>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => !loading && exportToExcel(allData, 'Global_Hajj_2026')}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 p-3.5 bg-slate-900 text-white rounded-2xl text-xs font-bold shadow-md active:bg-slate-800 transition-colors"
            >
              <FileSpreadsheet size={15} className="text-slate-300" />
              Exporter (.XLSX)
            </button>
            <button
              onClick={() => !loading && triggerPdfExport(allData, 'Tous les pèlerins')}
              disabled={loading}
              className="flex-1 flex items-center justify-center gap-2 p-3.5 bg-blue-600 text-white rounded-2xl text-xs font-bold shadow-md active:bg-blue-700 transition-colors"
            >
              <FileText size={15} className="text-blue-100" />
              Exporter (.PDF)
            </button>
          </div>
        </div>
      </div>

      {/* 💻 ───────────────────────────────────────────────────────────────────
          AFFICHAGE PC — HARMONIE BLEU / ÉMERAUDE / AMBRE
          ────────────────────────────────────────────────────────────────────── */}
      <div className="hidden md:flex flex-col min-h-screen bg-slate-50">
        
        {/* BANNIÈRE PC : Bleu 600 Uni (même esprit que le mobile) */}
        <header className="relative mt-4 mx-4 lg:mx-6 rounded-[32px] overflow-visible border border-blue-500 shadow-xs bg-blue-600">
          <div className="relative z-10 max-w-[1600px] mx-auto px-6 lg:px-10 py-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/20 border border-white/25 flex items-center justify-center font-black text-xl text-white shadow-xs">
                {nomAgence[0]?.toUpperCase() || 'H'}
              </div>

              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[10px] font-black bg-white/20 border border-white/20 text-white px-2.5 py-0.5 rounded-full uppercase tracking-widest">
                    {selectedYear === 'all' ? 'Toutes campagnes' : `Hajj ${selectedYear}`}
                  </span>
                  {!loading && (
                    <span className="text-[10px] font-semibold text-blue-100 bg-blue-700/50 border border-blue-400/20 px-2 py-0.5 rounded-full">
                      {nomAgence}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-black text-white tracking-tight leading-none">
                  Tableau de bord
                </h1>
                <p className="text-xs text-blue-100 font-medium mt-0.5 capitalize">{dateDuJour}</p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              {!loading && (
                <div className="flex items-center gap-2.5 bg-white/15 border border-white/20 rounded-2xl px-4 py-2.5">
                  <Wallet size={15} className="text-emerald-300 shrink-0" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-[9px] text-blue-100 font-bold uppercase tracking-wider">
                        {singleActiveCurrency ? `Encaissé (${singleActiveCurrency})` : 'Encaissé par devise'}
                      </p>
                      {canViewAmounts && (
                        <button
                          type="button"
                          onClick={handleToggleAmounts}
                          aria-label={financialVisible ? 'Masquer les montants' : 'Afficher les montants'}
                          title={financialVisible ? 'Masquer les montants' : 'Afficher les montants'}
                          className="w-5 h-5 rounded-full bg-white/15 hover:bg-white/25 text-blue-50 flex items-center justify-center transition cursor-pointer"
                        >
                          {financialVisible ? <EyeOff size={11} /> : <Eye size={11} />}
                        </button>
                      )}
                    </div>
                    {!financialVisible ? (
                      <p className="text-sm font-black text-white tabular-nums leading-none mt-0.5">••••••</p>
                    ) : singleActiveCurrency ? (
                      <p className="text-sm font-black text-white tabular-nums leading-none mt-0.5">
                        {recettesByCurrency[singleActiveCurrency].toLocaleString('fr-FR')}
                        <span className="text-[10px] font-bold text-blue-200 ml-1">{getHajjCurrencySymbol(singleActiveCurrency)}</span>
                      </p>
                    ) : (
                      <div className="flex items-center gap-2.5 flex-wrap mt-0.5">
                        {(activeCurrenciesInView.length > 0 ? activeCurrenciesInView : [HAJJ_CURRENCY_MAP.FCFA]).map((cur) => (
                          <span key={cur.code} className="text-xs font-black text-white tabular-nums leading-none">
                            {formatHajjMoney(recettesByCurrency[cur.code], cur.code, { compact: true })}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {!loading && (
                <div className="flex items-center gap-2.5 bg-white/15 border border-white/20 rounded-2xl px-4 py-2.5">
                  <Users size={15} className="text-blue-100 shrink-0" />
                  <div>
                    <p className="text-[9px] text-blue-100 font-bold uppercase tracking-wider">Inscrits</p>
                    <p className="text-sm font-black text-white tabular-nums leading-none">{stats.total}</p>
                  </div>
                </div>
              )}

              <div className="relative z-50 bg-white/15 border border-white/20 rounded-2xl px-3 py-1.5">
                <YearSelector />
              </div>

              <Link
                href="/hajj/ajouter-pelerin"
                className="inline-flex items-center gap-2 bg-white text-blue-600 dark:!bg-[#0E1014] dark:!text-[#F1F5F9] dark:border dark:border-white/15 text-xs font-black px-4 py-2.5 rounded-2xl hover:bg-blue-50 dark:hover:!bg-[#161920] transition-all shadow-xs dark:shadow-none"
              >
                <UserPlus size={14} />
                Nouveau pèlerin
              </Link>
            </div>
          </div>
        </header>

        {/* CORPS PRINCIPAL */}
        <main className="flex-1 max-w-[1600px] mx-auto w-full px-6 lg:px-10 pt-5 pb-12">
          {/* BARRE DE SÉLECTION DE DEVISE DESKTOP */}
          <div className="mb-5 flex items-center justify-between gap-3 flex-wrap">
            <HajjCurrencyTabs
              value={selectedDevise}
              onChange={setSelectedDevise}
              includeAll
              counts={deviseCounts}
              totalCount={yearPelerins.length}
            />
            <div className="flex items-center gap-3">
              <p className="text-xs font-bold text-slate-400 hidden xl:block">
                {selectedDevise === 'ALL'
                  ? 'Vue globale — totaux financiers séparés par devise'
                  : `Filtré sur les pèlerins en ${HAJJ_CURRENCY_MAP[selectedDevise].label}`}
              </p>
              <button
                type="button"
                onClick={openDesktopCommandPalette}
                className="inline-flex items-center gap-2 h-9 px-3 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-800 hover:border-slate-300 text-xs font-semibold shadow-2xs transition cursor-pointer"
              >
                <Search size={13} className="text-slate-400" />
                <span>Recherche rapide…</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-500">
                  Ctrl K
                </kbd>
              </button>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row gap-6 items-start w-full">

            {/* COLONNE CENTRALE */}
            <div className="flex-1 min-w-0 w-full flex flex-col gap-5">

              {/* KPI Cards */}
              <div className="grid grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                {mainCards.map((card, i) => (
                  <Tile
                    key={i}
                    card={card}
                    loading={loading}
                    onClick={() => !loading && openModal(card.label, card)}
                  />
                ))}
              </div>

              {/* Éligibles Nusuk */}
              {!loading && stats.eligiblesNusuk > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center bg-white">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
                        <CheckCircle2 size={16} />
                      </div>
                      <div>
                        <p className="text-sm font-black text-slate-900 tracking-tight">Éligibles Nusuk</p>
                        <p className="text-[10.5px] text-slate-500 font-medium">
                          {stats.eligiblesNusuk} pèlerins avec dossier + validation Gouv
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => openModal('Éligibles Nusuk')}
                      className="text-xs text-slate-700 font-bold hover:text-blue-600 flex items-center gap-1.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 px-3 py-1.5 rounded-xl transition-all cursor-pointer"
                    >
                      Voir tout <ArrowRight size={12} />
                    </button>
                  </div>

                  <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50/50 flex gap-2 flex-wrap">
                    {[
                      { key: 'all',  label: `Tous (${pelerinsEligiblesNusuk.length})` },
                      { key: 'full', label: `Payés (${pelerinsEligiblesNusuk.filter(p => (p.total_paye ?? 0) > 0).length})` },
                      { key: 'none', label: `Non payés (${pelerinsEligiblesNusuk.filter(p => (p.total_paye ?? 0) === 0).length})` },
                    ].map(f => (
                      <button
                        key={f.key}
                        onClick={() => setNusukPaymentFilter(f.key)}
                        className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                          nusukPaymentFilter === f.key
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {pelerinsEligiblesFiltrés.slice(0, 6).map((p, i) => (
                      <li key={p.id || i}>
                        <Link
                          href={`/hajj/pelerin?id=${p.id}`}
                          onMouseEnter={() => router.prefetch(`/hajj/pelerin?id=${p.id}`)}
                          className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition-colors group"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <PelerinThumb p={p} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 group-hover:text-blue-700 transition-colors truncate">{p.prenom} {p.nom_complet}</p>
                              <p className="text-[10px] text-slate-400 truncate">{p.telephone_pelerin || '—'}</p>
                            </div>
                          </div>
                          <div className="shrink-0 flex items-center gap-2">
                            {(p.total_paye ?? 0) > 0 ? (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl shadow-xs tabular-nums">
                                {financialVisible ? formatHajjMoney(p.total_paye, p.devise) : '••••••'}
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl shadow-xs">
                                Impayé
                              </span>
                            )}
                            <ChevronRight size={14} className="text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>

                  <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between flex-wrap gap-2">
                    <p className="text-xs text-slate-500 font-semibold">
                      <span className="font-black text-slate-800">{pelerinsEligiblesFiltrés.length}</span> pèlerin(s) affiché(s)
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => exportToExcel(pelerinsEligiblesFiltrés, 'Eligibles_Nusuk')}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all shadow-xs"
                      >
                        <FileSpreadsheet size={12} /> Excel
                      </button>
                      <button
                        onClick={() => triggerPdfExport(pelerinsEligiblesFiltrés, 'Pèlerins éligibles')}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-all shadow-xs"
                      >
                        <FileText size={12} /> PDF
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Flux récent */}
              {derniersPelerins.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-slate-100">
                        <Calendar size={14} className="text-slate-600" />
                      </div>
                      <p className="text-xs font-black text-slate-700 uppercase tracking-wider">Flux récent</p>
                    </div>
                    <Link
                      href="/hajj/liste-pelerins"
                      className="text-xs text-blue-600 font-black hover:text-blue-800 flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-100 px-3 py-1.5 rounded-xl transition-all"
                    >
                      Voir tout <ArrowRight size={11} />
                    </Link>
                  </div>

                  <ul className="divide-y divide-slate-100">
                    {derniersPelerins.map((p, i) => (
                      <li key={p.id || i}>
                        <Link
                          href={`/hajj/pelerin?id=${p.id}`}
                          onMouseEnter={() => router.prefetch(`/hajj/pelerin?id=${p.id}`)}
                          className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition-colors group"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <PelerinThumb p={p} size="sm" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-800 group-hover:text-blue-700 transition-colors truncate">{p.prenom} {p.nom_complet}</p>
                              <div className="flex gap-1.5 mt-0.5 flex-wrap items-center">
                                {p.agences?.nom_agence && (
                                  <span className="text-[9px] text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded-md font-semibold">
                                    {p.agences.nom_agence}
                                  </span>
                                )}
                                {p.document_url ? (
                                  <span className="text-[9px] text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded-md font-bold">✓ Dossier</span>
                                ) : (
                                  <span className="text-[9px] text-amber-700 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded-md font-bold">✗ Incomplet</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0 flex items-center gap-2">
                            {(p.total_paye ?? 0) > 0 ? (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl shadow-xs tabular-nums">
                                {financialVisible ? formatHajjMoney(p.total_paye, p.devise) : '••••••'}
                              </span>
                            ) : (
                              <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl shadow-xs">
                                Impayé
                              </span>
                            )}
                            <ChevronRight size={14} className="text-slate-300 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all" />
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>

                  <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/40 flex justify-end gap-2">
                    <button
                      onClick={() => !loading && exportToExcel(allData, 'Global_Hajj_2026')}
                      disabled={loading}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all shadow-xs"
                    >
                      <FileSpreadsheet size={12} className="text-slate-600" /> Excel
                    </button>
                    <button
                      onClick={() => !loading && triggerPdfExport(allData, 'Tous les pèlerins')}
                      disabled={loading}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-all shadow-xs"
                    >
                      <FileText size={12} /> PDF
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* COLONNE LATÉRALE */}
            <div className="w-full lg:w-72 xl:w-80 shrink-0 flex flex-col gap-4">

              {/* Anomalies */}
              {!loading && alerts.length > 0 && (
                <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 rounded-lg bg-slate-100">
                        <AlertTriangle size={13} className="text-slate-600" />
                      </div>
                      <p className="text-xs font-black text-slate-700 uppercase tracking-wider">Points d'attention</p>
                    </div>
                    <span className="text-[10px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                      {alerts.length}
                    </span>
                  </div>

                  <div className="p-3 flex flex-col gap-2">
                    {alerts.map((a, i) => (
                      <AlertPill key={i} alert={a} onClick={() => openModal(a.filter)} />
                    ))}
                  </div>
                </div>
              )}

              {/* Répartition des paiements (Anneau SVG sobre monochrome bleu/ardoise) */}
              {!loading && stats.total > 0 && (() => {
                const nbSoldes = allData.filter((p) => (p.prix_package ?? 0) > 0 && (p.total_paye ?? 0) >= (p.prix_package ?? 0)).length
                const nbNonPayes = allData.filter((p) => (p.total_paye ?? 0) <= 0).length
                const nbPartiels = Math.max(0, stats.total - nbSoldes - nbNonPayes)
                const total = Math.max(1, stats.total)
                const r = 34
                const c = 2 * Math.PI * r
                const lenSolde = (nbSoldes / total) * c
                const lenPartiel = (nbPartiels / total) * c
                const lenNonPaye = (nbNonPayes / total) * c
                const pctSolde = Math.round((nbSoldes / total) * 100)

                return (
                  <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-slate-100">
                          <Wallet size={13} className="text-slate-600" />
                        </div>
                        <p className="text-xs font-black text-slate-700 uppercase tracking-wider">Paiements</p>
                      </div>
                      <span className="text-[11px] font-bold text-slate-400 tabular-nums">{stats.total} dossiers</span>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="relative w-24 h-24 shrink-0">
                        <svg viewBox="0 0 88 88" className="w-24 h-24 -rotate-90">
                          <circle cx="44" cy="44" r={r} fill="none" className="stroke-slate-100 dark:stroke-[#222733]" strokeWidth="10" />
                          {nbSoldes > 0 && (
                            <circle
                              cx="44"
                              cy="44"
                              r={r}
                              fill="none"
                              stroke="#2563eb"
                              strokeWidth="10"
                              strokeDasharray={`${lenSolde} ${c}`}
                              strokeDashoffset={0}
                            />
                          )}
                          {nbPartiels > 0 && (
                            <circle
                              cx="44"
                              cy="44"
                              r={r}
                              fill="none"
                              className="stroke-[#93c5fd] dark:stroke-[#60A5FA]/55"
                              strokeWidth="10"
                              strokeDasharray={`${lenPartiel} ${c}`}
                              strokeDashoffset={-lenSolde}
                            />
                          )}
                          {nbNonPayes > 0 && (
                            <circle
                              cx="44"
                              cy="44"
                              r={r}
                              fill="none"
                              className="stroke-[#cbd5e1] dark:stroke-[#32394A]"
                              strokeWidth="10"
                              strokeDasharray={`${lenNonPaye} ${c}`}
                              strokeDashoffset={-(lenSolde + lenPartiel)}
                            />
                          )}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-base font-black text-slate-900 tabular-nums leading-none">{pctSolde}%</span>
                          <span className="text-[9px] font-bold text-slate-400 uppercase mt-0.5">Soldés</span>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        {[
                          { label: 'Soldés', count: nbSoldes, dot: 'bg-blue-600' },
                          { label: 'Partiels', count: nbPartiels, dot: 'bg-blue-300' },
                          { label: 'Non payés', count: nbNonPayes, dot: 'bg-slate-300' },
                        ].map((row) => (
                          <div key={row.label} className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 text-slate-600 font-semibold truncate">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${row.dot}`} />
                              {row.label}
                            </span>
                            <span className="font-black text-slate-900 tabular-nums">{row.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              })()}

              {/* Processus Métiers */}
              {!loading && (
                <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-xs">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="p-1.5 rounded-lg bg-slate-100">
                      <TrendingUp size={13} className="text-slate-600" />
                    </div>
                    <p className="text-xs font-black text-slate-700 uppercase tracking-wider">Avancement</p>
                  </div>

                  <div className="flex flex-col gap-4">
                    {[
                      { label: 'Dossiers', pct: stats.tauxCompletion },
                      { label: 'Paiements', pct: stats.tauxPaiement },
                      { label: 'Gouv', pct: stats.tauxGouv },
                      { label: 'Nusuk', pct: stats.tauxNusuk },
                    ].map((r, i) => (
                      <div key={i}>
                        <div className="flex justify-between items-center mb-1.5">
                          <span className="text-xs text-slate-600 font-semibold">{r.label}</span>
                          <span className="text-xs font-black px-2 py-0.5 rounded-lg bg-slate-100 text-slate-800 tabular-nums">
                            {r.pct}%
                          </span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-600"
                            style={{ width: `${r.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Vue globale — Ardoise sobre */}
              {!loading && (
                <div className="rounded-2xl p-5 text-white shadow-xs bg-slate-900 border border-slate-800">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">Synthèse</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { label: 'Dossiers', val: `${stats.tauxCompletion}%` },
                      { label: 'Payés',    val: `${stats.tauxPaiement}%` },
                      { label: 'Gouv',     val: `${stats.tauxGouv}%` },
                      { label: 'Nusuk',    val: `${stats.tauxNusuk}%` },
                    ].map((item, i) => (
                      <div key={i} className="bg-white/8 rounded-xl p-2.5 border border-white/10">
                        <p className="text-[9.5px] text-slate-400 font-bold uppercase tracking-wider">{item.label}</p>
                        <p className="text-lg font-black text-white tabular-nums leading-none mt-1">{item.val}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {/* MODALE KPI (Swipe 60 FPS GPU + bouton Fermer) */}
      {modal && (
        <div className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            ref={kpiBackdropRef}
            onClick={closeKpiSheet}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150"
          />
          <div
            ref={kpiSheetRef}
            {...kpiSwipeHandlers}
            style={{ willChange: 'transform' }}
            className="relative z-10 bg-white w-full sm:max-w-3xl rounded-t-[2rem] sm:rounded-2xl shadow-xl h-[86dvh] sm:h-auto max-h-[88dvh] sm:max-h-[calc(100vh-80px)] flex flex-col border border-slate-100 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <NativeSheetGrabber grabberRef={kpiGrabberRef} className="sm:hidden" />
            <div data-sheet-handle="true" className="flex items-center justify-between px-5 pb-4 pt-1 sm:py-4 border-b border-slate-100 shrink-0">
              <div>
                {modal.card ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-black uppercase tracking-widest text-slate-500">{modal.card.tag || 'Carte'}</span>
                      {modal.card.progress != null && (
                        <span className="text-xs font-semibold px-2 py-1 rounded-full bg-slate-100 text-slate-600">{modal.card.progress}%</span>
                      )}
                    </div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">{modal.card.label}</h2>
                    <p className="text-sm text-slate-600 mt-1 font-black tracking-tight">{modal.card.value}</p>
                    {modal.card.subtext && <p className="text-xs text-slate-400 mt-1">{modal.card.subtext}</p>}
                  </>
                ) : (
                  <>
                    <h2 className="text-base sm:text-lg font-black text-slate-900">{modal.title}</h2>
                    <p className="text-xs text-slate-400 mt-0.5">{filteredItems.length} pèlerin(s)</p>
                  </>
                )}
              </div>
              <button onClick={closeKpiSheet} aria-label="Fermer" className="p-2 rounded-xl bg-slate-50 text-slate-400 border border-slate-100 cursor-pointer"><X size={16} /></button>
            </div>

            <div className="px-5 py-3.5 border-b border-slate-100 space-y-3 bg-slate-50/50 shrink-0">
              <div className="flex gap-2">
                <div className="flex-1 relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Rechercher..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-blue-500 bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-y-auto overscroll-contain flex-1">
              {filteredItems.length === 0 ? (
                <ArchitecturalEmptyState
                  kind="pilgrims"
                  compact
                  title="Aucun pèlerin dans cette vue"
                  description="Essayez un autre mot-clé ou réinitialisez votre filtre."
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {filteredItems.map((p, i) => (
                    <li
                      key={p.id || i}
                      onClick={() => {
                        if (!p.id) return
                        hapticTap()
                        setModal(null)
                        router.push(`/hajj/pelerin?id=${p.id}`)
                      }}
                      className="px-5 py-3 flex items-center justify-between gap-3 active:bg-slate-50 hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <PelerinThumb p={p} size="md" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate">{p.prenom} {p.nom_complet}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {p.telephone_pelerin || p.num_passeport || 'Pas de numéro'}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right flex items-center gap-2">
                        <span className={`text-xs font-black tabular-nums ${(p.total_paye ?? 0) > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>
                          {financialVisible && (p.total_paye ?? 0) > 0 ? formatHajjMoney(p.total_paye, p.devise, { compact: true }) : financialVisible ? 'Impayé' : '••••••'}
                        </span>
                        <ChevronRight size={14} className="text-slate-300" />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-slate-50/50 shrink-0 space-y-2.5">
              <div className="flex flex-wrap gap-2 items-center justify-between">
                <p className="text-xs text-slate-400 font-medium">
                  {filteredItems.length} pèlerin(s) affiché(s)
                </p>
                <div className="flex gap-2 flex-wrap">
                  <button
                    onClick={() => exportToExcel(filteredItems, modal.title)}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition-all shadow-xs cursor-pointer"
                  >
                    <FileSpreadsheet size={13} className="text-slate-600" />
                    Excel
                  </button>
                  <button
                    onClick={() => triggerPdfExport(filteredItems, modal.title)}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 transition-all shadow-xs cursor-pointer"
                  >
                    <FileText size={13} />
                    PDF
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={closeKpiSheet}
                className="sm:hidden w-full h-11 rounded-2xl bg-slate-100 border border-slate-200/70 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
              >
                <X size={15} />
                <span>Fermer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <AmountPrivacyPinModal
        open={amountPinOpen}
        onClose={() => setAmountPinOpen(false)}
        onVerified={() => {
          revealAmounts()
          setAmountPinOpen(false)
        }}
      />
    </div>
  )
}