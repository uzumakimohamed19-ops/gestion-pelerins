'use client'
import { useEffect, useLayoutEffect, useState, useRef, useMemo, useCallback, useDeferredValue } from 'react'
import { useQuery, usePowerSync } from '@powersync/react'
import { requireSupabaseRows, supabase, getUser } from '@/lib/supabase'
import { useYear } from '@/lib/YearContext'
import { useUI } from '@/lib/UIContext'
import { useWorkProfile } from '@/lib/ProfileContext'
import { notifyDirectorActivity } from '@/lib/directorAlerts'
import { YearSelector } from '@/components/YearSelector'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Search, Download, Plus, ChevronRight, Loader2, Calendar, Hash,
  Building2, Phone, X, FileText, FileSpreadsheet, CheckSquare, Square, Filter, Trash2,
  TrendingUp, AlertCircle, CheckCircle2, Clock, SlidersHorizontal,
  ChevronDown, Eye, EyeOff, MessageCircle, Syringe, UserCheck, BookOpen, Globe,
  ArrowDown, ArrowUp, FolderArchive, Check, Copy, ArrowUpDown, ChevronLeft, FileCheck
} from 'lucide-react'
import { openDesktopCommandPalette } from '@/components/hajj/DesktopCommandPalette'
import { saveBlobToDevice } from '@/lib/nativeShare'
import dynamic from 'next/dynamic'
import { getPassportPublicUrl } from '@/lib/hajjPassport'
import {
  exportPelerinDocuments,
  type PelerinDocsExportOptions,
} from '@/lib/pelerinDocsExport'
import {
  generateAndPrintPelerinListPDF,
  type PelerinPdfOptions,
} from '@/lib/pelerinListPdf'
import { useAgencyBranding } from '@/lib/useAgencyBranding'
import MobilePullToRefresh from '@/components/MobilePullToRefresh'
import SwipeablePelerinRow from '@/components/hajj/SwipeablePelerinRow'
import VoiceMicButton from '@/components/VoiceMicButton'
import { useScreenWakeLock } from '@/lib/nativeWakeLock'
import { useHajjAmountPrivacy } from '@/lib/hajjAmountPrivacy'
import AmountPrivacyPinModal from '@/components/hajj/AmountPrivacyPinModal'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { hapticError, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { NativeSheetGrabber, useNativeSheetSwipe } from '@/components/ui/NativeBottomSheet'
import { SlidingSegmentedControl } from '@/components/ui/SlidingSegmentedControl'
import { useScrolledTopBar } from '@/lib/useScrolledTopBar'

const NativeImageLightbox = dynamic(
  () => import('@/components/NativeImageLightbox'),
  { ssr: false }
)

const PelerinPdfModal = dynamic(
  () => import('@/components/hajj/PelerinPdfModal').then((m) => m.PelerinPdfModal),
  { ssr: false }
)
const PelerinDocsExportModal = dynamic(
  () => import('@/components/hajj/PelerinDocsExportModal').then((m) => m.PelerinDocsExportModal),
  { ssr: false }
)
const WhatsAppTemplatesSheet = dynamic(
  () => import('@/components/hajj/WhatsAppTemplatesSheet'),
  { ssr: false }
)
import { HajjCurrencyTabs } from '@/components/HajjCurrencySelector'
import {
  HAJJ_CURRENCIES,
  HAJJ_CURRENCY_MAP,
  countByCurrency,
  formatHajjMoney,
  formatHajjMoneyPdf,
  getHajjCurrencySymbol,
  groupTotalsByCurrency,
  normalizeHajjCurrency,
  type HajjCurrency,
  type HajjCurrencyFilter,
} from '@/lib/hajjCurrency'

interface Pelerin {
  id: string
  prenom: string
  nom_complet: string
  num_passeport: string
  telephone_pelerin: string
  document_url: string
  photo_url?: string | null
  notes?: string | null
  date_naissance?: string
  date_expiration?: string
  created_at?: string
  reference?: string
  agence_ou_personne_associee?: string
  total_paye: number
  prix_package: number
  devise: HajjCurrency
  sur_plateforme_gouv: boolean
  sur_plateforme_nusuk: boolean
  hajj_session_id?: string | null
  campagne?: number
  date_depart?: string
  date_retour?: string
  hotel_mecque?: string | null
  hotel_medine?: string | null
  chambre_mecque_id?: string | null
  chambre_medine_id?: string | null
  vacciné?: number | boolean
  visite_medicale?: number | boolean
  formation_suivie?: number | boolean
  visa_obtenu?: number | boolean
  hotel_statut?: number | boolean
  agences?: { nom_agence?: string }
}

type FilterType = 'date' | 'reference' | 'agence' | 'phone' | 'date_depart' | 'date_retour' | 'hotel' | null
type PaiementStatut = 'all' | 'complet' | 'partiel' | 'non_paye'

const FILTERS_STORAGE_KEY = 'liste_pelerins_filters'

// Formateur strict sans caractère d'échappement (espace pur)
const formatMoney = (val: number | string | null | undefined): string => {
  const num = Math.round(Number(val) || 0)
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

const getPaiementStatut = (p: Pelerin): PaiementStatut => {
  const pct = p.prix_package > 0 ? (p.total_paye / p.prix_package) * 100 : 0
  if (pct >= 100) return 'complet'
  if (pct > 0) return 'partiel'
  return 'non_paye'
}

const getPaiementBadgeColor = (statut: PaiementStatut) => {
  if (statut === 'complet') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (statut === 'partiel') return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-red-50 text-red-700 border-red-200'
}

export default function ListePelerins() {
  const { selectedYear } = useYear()
  const { setHideNavbar } = useUI()
  const { profile: workProfile, canViewAmounts } = useWorkProfile()
  const { amountsVisible, revealAmounts, hideAmounts } = useHajjAmountPrivacy()
  const [amountPinOpen, setAmountPinOpen] = useState(false)
  const globalAmountsVisible = canViewAmounts && amountsVisible
  const handleToggleGlobalAmounts = (e?: React.MouseEvent) => {
    e?.stopPropagation()
    hapticTap()
    if (globalAmountsVisible) {
      hideAmounts()
    } else {
      setAmountPinOpen(true)
    }
  }
  const db = usePowerSync()
  const router = useRouter()

  // Ordre de tri sélectionnable (DÉCROISSANT par défaut) + tri par colonne PC + densité
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc')
  const [sortColumn, setSortColumn] = useState<'num' | 'nom' | 'passeport' | 'nusuk' | 'paiement'>('num')
  const [tableDensity, setTableDensity] = useState<'comfort' | 'compact'>(() => {
    if (typeof window !== 'undefined') {
      try {
        return localStorage.getItem('hajj_pc_table_density') === 'compact' ? 'compact' : 'comfort'
      } catch {}
    }
    return 'comfort'
  })
  const [copiedCellKey, setCopiedCellKey] = useState<string | null>(null)
  const pcSearchInputRef = useRef<HTMLInputElement | null>(null)
  const [nomAgenceLocale, setNomAgenceLocale] = useState<string>('')
  const agencyBranding = useAgencyBranding(nomAgenceLocale)

  const handleToggleColumnSort = (col: 'num' | 'nom' | 'passeport' | 'nusuk' | 'paiement') => {
    if (sortColumn === col) {
      setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))
    } else {
      setSortColumn(col)
      setSortOrder(col === 'nom' || col === 'passeport' ? 'asc' : 'desc')
    }
  }

  const handleToggleDensity = (next: 'comfort' | 'compact') => {
    setTableDensity(next)
    try {
      localStorage.setItem('hajj_pc_table_density', next)
    } catch {}
  }

  const handleCopyText = async (value: string, cellKey: string, label: string) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopiedCellKey(cellKey)
      showToast(`${label} copié : ${value}`)
      window.setTimeout(() => {
        setCopiedCellKey((cur) => (cur === cellKey ? null : cur))
      }, 1500)
    } catch {
      showToast('Impossible de copier dans le presse-papiers.', 'error')
    }
  }

  // 1. REQUÊTE RÉACTIVE : Toujours récupérée par ordre d'inscription de base
  const { data: rawPelerins, isLoading: loading } = useQuery<any>(
    `SELECT 
      p.*,
      a.nom_agence as agence_nom_agence
     FROM pelerins p
     LEFT JOIN agences a ON p.agence_id = a.id
     ORDER BY p.created_at ASC`
  )

  // 🎯 CALCUL DE LA NUMÉROTATION FIXE ABSOLUE (Le 1er inscrit reste #1 à jamais)
  const pelerinNumberMap = useMemo(() => {
    const map = new Map<string, number>()
    if (!rawPelerins) return map

    // Filtre par année pour établir la numérotation officielle de la campagne
    const allChronological = rawPelerins
      .filter((p: any) => {
        if (selectedYear === 'all') return true
        return p.campagne !== undefined && p.campagne !== null && Number(p.campagne) === Number(selectedYear)
      })
      .sort((a: any, b: any) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime())

    allChronological.forEach((p: any, idx: number) => {
      map.set(p.id, idx + 1)
    })

    return map
  }, [rawPelerins, selectedYear])

  const pelerins: Pelerin[] = useMemo(() => {
    if (!rawPelerins) return []
    const mapped = rawPelerins.map((p: any) => ({
      ...p,
      total_paye: Number(p.total_paye || 0),
      prix_package: Number(p.prix_package || 0),
      devise: normalizeHajjCurrency(p.devise),
      sur_plateforme_gouv: Boolean(p.sur_plateforme_gouv),
      sur_plateforme_nusuk: Boolean(p.sur_plateforme_nusuk),
      campagne: p.campagne ? Number(p.campagne) : undefined,
      agences: p.agence_nom_agence ? { nom_agence: p.agence_nom_agence } : undefined
    }))

    const filtered = selectedYear === 'all'
      ? mapped
      : mapped.filter((p: Pelerin) => p.campagne !== undefined && p.campagne !== null && Number(p.campagne) === Number(selectedYear))

    // Application du tri d'affichage (décroissant par défaut)
    return [...filtered].sort((a, b) => {
      const timeA = new Date(a.created_at || 0).getTime()
      const timeB = new Date(b.created_at || 0).getTime()
      return sortOrder === 'desc' ? timeB - timeA : timeA - timeB
    })
  }, [rawPelerins, selectedYear, sortOrder])

  const [searchTerm, setSearchTerm] = useState('')
  const [role, setRole] = useState<string>('staff')

  const [activeFilterType, setActiveFilterType] = useState<FilterType>(null)
  const [selectedFilterValue, setSelectedFilterValue] = useState<string | null>(null)
  const [statutPaiementFilter, setStatutPaiementFilter] = useState<PaiementStatut>('all')
  const [deviseFilter, setDeviseFilter] = useState<HajjCurrencyFilter>('ALL')
  const [plateformeFilter, setPlateformeFilter] = useState<'all' | 'gouv' | 'nusuk' | 'both' | 'neither'>('all')
  const [hotelFilter, setHotelFilter] = useState<string>('all')
  const [showFilterPanel, setShowFilterPanel] = useState(false)
  const filtersRestoredRef = useRef(false)

  const [showPdfModal, setShowPdfModal] = useState(false)
  const [showDocsExportModal, setShowDocsExportModal] = useState(false)

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [selectMode, setSelectMode] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)

  const [showExportMenu, setShowExportMenu] = useState(false)
  const exportRef = useRef<HTMLDivElement>(null)

  const [quickViewPelerin, setQuickViewPelerin] = useState<Pelerin | null>(null)
  const [quickViewUpdating, setQuickViewUpdating] = useState(false)
  const [quickPaymentMontant, setQuickPaymentMontant] = useState('')

  // État de chargement pour le téléchargement groupé ZIP
  const [isDownloadingZip, setIsDownloadingZip] = useState(false)
  const [zipProgress, setZipProgress] = useState('')

  // Tiroirs natifs dédiés à la version mobile
  const [mobileFilterSheetOpen, setMobileFilterSheetOpen] = useState(false)
  const [mobileExportSheetOpen, setMobileExportSheetOpen] = useState(false)
  const [waTemplatePelerin, setWaTemplatePelerin] = useState<Pelerin | null>(null)
  const [previewLightbox, setPreviewLightbox] = useState<{ src: string; title: string; fileName: string } | null>(null)

  useScreenWakeLock(isDownloadingZip)
  const mobileTopScrolled = useScrolledTopBar(12)
  useRegisterBackOverlay(mobileFilterSheetOpen, () => setMobileFilterSheetOpen(false))
  useRegisterBackOverlay(mobileExportSheetOpen, () => setMobileExportSheetOpen(false))
  useRegisterBackOverlay(Boolean(quickViewPelerin), () => setQuickViewPelerin(null))
  useLockBodyScroll(
    Boolean(
      quickViewPelerin ||
        mobileFilterSheetOpen ||
        mobileExportSheetOpen ||
        showDeleteConfirm
    )
  )

  const qvSwipe = useNativeSheetSwipe({
    open: Boolean(quickViewPelerin),
    onClose: () => setQuickViewPelerin(null),
  })
  const exportSwipe = useNativeSheetSwipe({
    open: mobileExportSheetOpen,
    onClose: () => setMobileExportSheetOpen(false),
  })
  const filterSwipe = useNativeSheetSwipe({
    open: mobileFilterSheetOpen,
    onClose: () => setMobileFilterSheetOpen(false),
  })

  // Toast natif flottant (remplace les alert() navigateur)
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    if (type === 'error') hapticError()
    else hapticSuccess()
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast({ text, type })
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 2800)
  }, [])
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  // Swipe-to-dismiss sur les Bottom Sheets mobiles (glisser l'en-tête vers le bas > 80px)
  const [sheetDragY, setSheetDragY] = useState(0)
  const sheetDragStartYRef = useRef<number | null>(null)
  const sheetDragYRef = useRef(0)
  const getSheetDragHandlers = (onClose: () => void) => ({
    onTouchStart: (e: React.TouchEvent) => {
      sheetDragStartYRef.current = e.touches[0].clientY
      sheetDragYRef.current = 0
      setSheetDragY(0)
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (sheetDragStartYRef.current === null) return
      const dy = e.touches[0].clientY - sheetDragStartYRef.current
      if (dy > 0) {
        sheetDragYRef.current = dy
        setSheetDragY(dy)
      }
    },
    onTouchEnd: () => {
      const dragged = sheetDragYRef.current
      sheetDragStartYRef.current = null
      sheetDragYRef.current = 0
      setSheetDragY(0)
      if (dragged > 80) onClose()
    },
    onTouchCancel: () => {
      sheetDragStartYRef.current = null
      sheetDragYRef.current = 0
      setSheetDragY(0)
    },
  })

  // Cartes Synthèse empilées (mode deck tactile mobile : glisser gauche/droite pour changer)
  const [heroSlideIndex, setHeroSlideIndex] = useState(0)
  const [heroDragX, setHeroDragX] = useState(0)
  const heroTouchStartRef = useRef<{ x: number; y: number } | null>(null)
  const heroSwipeLockedRef = useRef<'horizontal' | 'vertical' | null>(null)
  const heroDragXRef = useRef(0)

  const handleHeroDeckTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0]
    if (!t) return
    heroTouchStartRef.current = { x: t.clientX, y: t.clientY }
    heroSwipeLockedRef.current = null
    heroDragXRef.current = 0
    setHeroDragX(0)
  }

  const handleHeroDeckTouchMove = (e: React.TouchEvent) => {
    if (!heroTouchStartRef.current) return
    const t = e.touches[0]
    if (!t) return
    const dx = t.clientX - heroTouchStartRef.current.x
    const dy = t.clientY - heroTouchStartRef.current.y

    if (!heroSwipeLockedRef.current) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        heroSwipeLockedRef.current = 'horizontal'
      } else if (Math.abs(dy) > 10) {
        heroSwipeLockedRef.current = 'vertical'
        return
      } else {
        return
      }
    }

    if (heroSwipeLockedRef.current === 'horizontal') {
      const clamped = Math.max(-130, Math.min(130, dx))
      heroDragXRef.current = clamped
      setHeroDragX(clamped)
    }
  }

  const handleHeroDeckTouchEnd = () => {
    const dragged = heroDragXRef.current
    heroTouchStartRef.current = null
    heroSwipeLockedRef.current = null
    heroDragXRef.current = 0
    setHeroDragX(0)
    if (dragged < -42) {
      setHeroSlideIndex(prev => (prev + 1) % 3)
    } else if (dragged > 42) {
      setHeroSlideIndex(prev => (prev + 2) % 3)
    }
  }

  // Bouton flottant "Retour en haut" (mobile uniquement)
  const [showScrollTop, setShowScrollTop] = useState(false)
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setShowScrollTop(prev => (y > 450 ? true : y < 280 ? false : prev))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Appui long sur une carte mobile pour activer la sélection multiple
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressTriggeredRef = useRef(false)
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null)
  const cancelCardLongPress = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    longPressOriginRef.current = null
  }, [])
  useEffect(() => () => cancelCardLongPress(), [cancelCardLongPress])

  const anyMobileOverlayOpen = Boolean(
    quickViewPelerin ||
    showDeleteConfirm ||
    showPdfModal ||
    showDocsExportModal ||
    mobileFilterSheetOpen ||
    mobileExportSheetOpen
  )
  useEffect(() => {
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 1024
    setHideNavbar(isMobileViewport && anyMobileOverlayOpen)
    if (!anyMobileOverlayOpen) {
      sheetDragStartYRef.current = null
      sheetDragYRef.current = 0
      setSheetDragY(0)
    }
    return () => setHideNavbar(false)
  }, [anyMobileOverlayOpen, setHideNavbar])

  useEffect(() => {
    if (filtersRestoredRef.current) return
    filtersRestoredRef.current = true
    try {
      const saved = sessionStorage.getItem(FILTERS_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed.activeFilterType !== undefined) setActiveFilterType(parsed.activeFilterType)
        if (parsed.selectedFilterValue !== undefined) setSelectedFilterValue(parsed.selectedFilterValue)
        if (parsed.statutPaiementFilter !== undefined) setStatutPaiementFilter(parsed.statutPaiementFilter)
        if (parsed.deviseFilter !== undefined) setDeviseFilter(parsed.deviseFilter)
        if (parsed.plateformeFilter !== undefined) setPlateformeFilter(parsed.plateformeFilter)
        if (parsed.hotelFilter !== undefined) setHotelFilter(parsed.hotelFilter)
        if (parsed.searchTerm !== undefined) setSearchTerm(parsed.searchTerm)
        if (parsed.showFilterPanel !== undefined) setShowFilterPanel(parsed.showFilterPanel)
      }
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    try {
      sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify({
        activeFilterType,
        selectedFilterValue,
        statutPaiementFilter,
        deviseFilter,
        plateformeFilter,
        hotelFilter,
        searchTerm,
        showFilterPanel,
      }))
    } catch { /* ignore */ }
  }, [activeFilterType, selectedFilterValue, statutPaiementFilter, deviseFilter, plateformeFilter, hotelFilter, searchTerm, showFilterPanel])

  const restoreScrollPosition = () => {
    const savedScroll = sessionStorage.getItem('liste_pelerins_scroll_y')
    if (savedScroll) {
      window.scrollTo({ top: parseInt(savedScroll, 10), behavior: 'instant' })
      sessionStorage.removeItem('liste_pelerins_scroll_y')
    }
  }

  useEffect(() => {
    const checkUser = async () => {
      try {
        const { data: { user } } = await getUser()
        if (!user) { router.push('/login'); return }
        const { data: profile } = await supabase
          .from('profiles')
          .select('role, agence_id, agences(nom_agence)')
          .eq('id', user.id)
          .single()

        if (profile?.role) setRole(profile.role)
        // @ts-expect-error join type
        const nomAg = profile?.agences?.nom_agence
        if (nomAg) setNomAgenceLocale(nomAg)
      } catch {
        if (navigator.onLine) router.push('/login')
      }
    }
    checkUser()
  }, [router])

  useLayoutEffect(() => {
    if (pelerins.length > 0) restoreScrollPosition()
  }, [pelerins])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) setShowExportMenu(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const uniqueHotels = useMemo(() => {
    const set = new Set<string>()
    pelerins.forEach(p => {
      if (p.hotel_mecque?.trim()) set.add(p.hotel_mecque.trim())
      if (p.hotel_medine?.trim()) set.add(p.hotel_medine.trim())
    })
    return Array.from(set).sort()
  }, [pelerins])

  const handleDeleteSelected = async () => {
    if (selectedIds.size === 0) return
    setDeleting(true)
    try {
      const idsArray = Array.from(selectedIds)
      const placeholders = idsArray.map(() => '?').join(',')
      const { data, error } = await supabase.from('pelerins').delete().in('id', idsArray).select('id')
      requireSupabaseRows(data, error, 'suppression des pèlerins', idsArray.length)
      await db.execute(`DELETE FROM pelerins WHERE id IN (${placeholders})`, idsArray)

      setSelectedIds(new Set())
      setSelectMode(false)
      setShowDeleteConfirm(false)
      showToast(`${idsArray.length} dossier${idsArray.length > 1 ? 's' : ''} supprimé${idsArray.length > 1 ? 's' : ''}`)
    } catch (err) {
      console.error(err)
      showToast('Erreur lors de la suppression.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  // 🎯 EXPORTATION FIABLE DES PASSEPORTS & PHOTOS D'IDENTITÉ (ZIP OU DIRECT, À PLAT OU SOUS-DOSSIERS)
  const openDocsExportModal = () => {
    const cible = selectedIds.size > 0
      ? pelerinsFiltrés.filter(p => selectedIds.has(p.id))
      : pelerinsFiltrés

    if (cible.length === 0) {
      showToast("Aucun pèlerin sélectionné ou trouvé.", 'error')
      return
    }
    setShowExportMenu(false)
    setMobileExportSheetOpen(false)
    setShowDocsExportModal(true)
  }

  const handleConfirmDocsExport = async (options: PelerinDocsExportOptions) => {
    const cible = selectedIds.size > 0
      ? pelerinsFiltrés.filter(p => selectedIds.has(p.id))
      : pelerinsFiltrés

    setShowDocsExportModal(false)
    if (cible.length === 0) {
      showToast("Aucun pèlerin sélectionné ou trouvé.", 'error')
      return
    }

    setIsDownloadingZip(true)
    setZipProgress(`Préparation de l'exportation (${cible.length} pèlerins)...`)

    try {
      const nomAgenceEffective = (
        agencyBranding.nom_agence ||
        nomAgenceLocale ||
        cible[0]?.agences?.nom_agence ||
        cible[0]?.agence_ou_personne_associee ||
        'Agence'
      ).trim()
      const campagneText =
        selectedYear === 'all' ? 'Toutes Campagnes' : `Campagne ${selectedYear}`

      const res = await exportPelerinDocuments({
        items: cible,
        options,
        agencyName: nomAgenceEffective,
        campagneLabel: campagneText,
        onProgress: (msg) => setZipProgress(msg),
      })

      if (res.cancelled) return

      if (res.totalWritten === 0) {
        showToast("Aucun fichier disponible pour les options choisies.", 'error')
        return
      }

      const parts: string[] = []
      if (options.includePassports) parts.push(`${res.passportsExported}/${res.passportsExpected} passeport(s)`)
      if (options.includePhotos) parts.push(`${res.photosExported}/${res.photosExpected} photo(s) ID`)

      const totalFailed = res.failedPassports.length + res.failedPhotos.length
      if (totalFailed > 0) {
        const failedSample = [...res.failedPhotos, ...res.failedPassports].slice(0, 3).join(', ')
        showToast(
          `Exporté (${parts.join(' • ')}) — ${totalFailed} échec(s) : ${failedSample}`,
          'error'
        )
      } else {
        const modeText =
          res.modeUsed === 'zip'
            ? 'ZIP téléchargé'
            : res.modeUsed === 'directory'
            ? 'Dossier enregistré'
            : 'Téléchargé'
        showToast(`${modeText} : ${parts.join(' • ')}`)
      }
    } catch (err) {
      console.error(err)
      showToast("Erreur lors de l'exportation des documents.", 'error')
    } finally {
      setIsDownloadingZip(false)
      setZipProgress('')
      setShowExportMenu(false)
    }
  }

  const exporterExcel = async () => {
    const { default: ExcelJS } = await import('exceljs')
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet('Liste Pèlerins')
    worksheet.columns = [
      { header: '#', key: 'num', width: 8 },
      { header: 'NOM COMPLET', key: 'nom', width: 35 },
      { header: 'NUMÉRO PASSEPORT', key: 'passeport', width: 22 },
      { header: 'TÉLÉPHONE', key: 'phone', width: 20 },
      { header: 'DATE NAISSANCE', key: 'naissance', width: 20 },
      { header: 'AGENCE ENREGISTREMENT', key: 'agence', width: 30 },
      { header: 'DEVISE', key: 'devise', width: 12 },
      { header: 'PACKAGE', key: 'package', width: 18 },
      { header: 'PAYÉ', key: 'paye', width: 18 },
      { header: 'RESTE', key: 'reste', width: 18 },
      { header: 'PLATEFORME GOUV', key: 'gouv', width: 20 },
      { header: 'PORTAIL NUSUK', key: 'nusuk', width: 20 },
    ]
    const headerRow = worksheet.getRow(1)
    headerRow.height = 28
    headerRow.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } }
      cell.font = { name: 'Arial', bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
      cell.border = { top: { style: 'thin', color: { argb: 'FF1E40AF' } }, bottom: { style: 'medium', color: { argb: 'FF0F172A' } } }
    })
    const excelRows = selectedIds.size > 0
      ? pelerinsTries.filter((p) => selectedIds.has(p.id))
      : pelerinsTries
    excelRows.forEach((p) => {
      const fixedNum = pelerinNumberMap.get(p.id) || '-'
      const row = worksheet.addRow({
        num: fixedNum,
        nom: `${p.prenom || ''} ${p.nom_complet}`.trim().toUpperCase(),
        passeport: p.num_passeport,
        phone: p.telephone_pelerin || 'N/A',
        naissance: p.date_naissance ? new Date(p.date_naissance).toLocaleDateString('fr-FR') : 'N/A',
        agence: p.agences?.nom_agence || 'N/A',
        devise: p.devise,
        package: formatHajjMoney(p.prix_package, p.devise),
        paye: formatHajjMoney(p.total_paye, p.devise),
        reste: formatHajjMoney(Math.max(0, (p.prix_package || 0) - (p.total_paye || 0)), p.devise),
        gouv: p.sur_plateforme_gouv ? '✅ OUI' : '❌ NON',
        nusuk: p.sur_plateforme_nusuk ? '✅ OUI' : '❌ NON',
      })
      row.height = 22
    })
    const buffer = await workbook.xlsx.writeBuffer()
    const fileName = `Liste Pelerins Hajj ${new Date().toISOString().slice(0, 10)}.xlsx`
    await saveBlobToDevice({
      blob: new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      fileName,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  }

  const getFilterOptions = (): string[] => {
    if (!activeFilterType) return []
    const rawOptions = pelerins.map(p => {
      switch (activeFilterType) {
        case 'date': return p.created_at ? new Date(p.created_at).toLocaleDateString('fr-FR') : 'N/A'
        case 'date_depart': return p.date_depart ? new Date(p.date_depart).toLocaleDateString('fr-FR') : 'N/A'
        case 'date_retour': return p.date_retour ? new Date(p.date_retour).toLocaleDateString('fr-FR') : 'N/A'
        case 'reference': return p.reference || 'Sans référence'
        case 'agence': return p.agence_ou_personne_associee || 'Non spécifié'
        case 'phone': return p.telephone_pelerin || 'Aucun numéro'
        default: return ''
      }
    })
    return Array.from(new Set(rawOptions.filter(Boolean)))
  }

  const deferredSearchTerm = useDeferredValue(searchTerm)

  const pelerinsFiltrés = useMemo(() => {
    return pelerins.filter(p => {
      const q = (deferredSearchTerm || '').trim().toLowerCase()
      const matchesSearch = !q ||
        String(p.nom_complet || '').toLowerCase().includes(q) ||
        String(p.num_passeport || '').toLowerCase().includes(q) ||
        String(p.agences?.nom_agence || '').toLowerCase().includes(q) ||
        String(p.telephone_pelerin || '').toLowerCase().includes(q) ||
        String(p.reference || '').toLowerCase().includes(q) ||
        String(p.prenom || '').toLowerCase().includes(q) ||
        String(p.hotel_mecque || '').toLowerCase().includes(q) ||
        String(p.hotel_medine || '').toLowerCase().includes(q)

      if (!matchesSearch) return false
      if (deviseFilter !== 'ALL' && p.devise !== deviseFilter) return false
      if (statutPaiementFilter !== 'all' && getPaiementStatut(p) !== statutPaiementFilter) return false
      if (plateformeFilter === 'gouv' && !p.sur_plateforme_gouv) return false
      if (plateformeFilter === 'nusuk' && !p.sur_plateforme_nusuk) return false
      if (plateformeFilter === 'both' && !(p.sur_plateforme_gouv && p.sur_plateforme_nusuk)) return false
      if (plateformeFilter === 'neither' && (p.sur_plateforme_gouv || p.sur_plateforme_nusuk)) return false

      if (hotelFilter !== 'all') {
        const matchHotel = (p.hotel_mecque?.trim() === hotelFilter) || (p.hotel_medine?.trim() === hotelFilter)
        if (!matchHotel) return false
      }

      if (selectedFilterValue) {
        switch (activeFilterType) {
          case 'date': return (p.created_at ? new Date(p.created_at).toLocaleDateString('fr-FR') : 'N/A') === selectedFilterValue
          case 'date_depart': return (p.date_depart ? new Date(p.date_depart).toLocaleDateString('fr-FR') : 'N/A') === selectedFilterValue
          case 'date_retour': return (p.date_retour ? new Date(p.date_retour).toLocaleDateString('fr-FR') : 'N/A') === selectedFilterValue
          case 'reference': return (p.reference || 'Sans référence') === selectedFilterValue
          case 'agence': return (p.agence_ou_personne_associee || 'Non spécifié') === selectedFilterValue
          case 'phone': return (p.telephone_pelerin || 'Aucun numéro') === selectedFilterValue
          default: return true
        }
      }
      return true
    })
  }, [pelerins, deferredSearchTerm, deviseFilter, statutPaiementFilter, plateformeFilter, hotelFilter, selectedFilterValue, activeFilterType])

  // Tri colonnes PC (conserve l'ordre chronologique par défaut quand sortColumn === 'num')
  const pelerinsTries = useMemo(() => {
    if (sortColumn === 'num') return pelerinsFiltrés
    const dir = sortOrder === 'asc' ? 1 : -1
    return [...pelerinsFiltrés].sort((a, b) => {
      if (sortColumn === 'nom') {
        const na = `${a.prenom || ''} ${a.nom_complet || ''}`.trim()
        const nb = `${b.prenom || ''} ${b.nom_complet || ''}`.trim()
        return na.localeCompare(nb, 'fr', { sensitivity: 'base' }) * dir
      }
      if (sortColumn === 'passeport') {
        return String(a.num_passeport || '').localeCompare(String(b.num_passeport || ''), 'fr') * dir
      }
      if (sortColumn === 'nusuk') {
        return ((a.sur_plateforme_nusuk ? 1 : 0) - (b.sur_plateforme_nusuk ? 1 : 0)) * dir
      }
      if (sortColumn === 'paiement') {
        const pctA = a.prix_package > 0 ? a.total_paye / a.prix_package : 0
        const pctB = b.prix_package > 0 ? b.total_paye / b.prix_package : 0
        if (pctA !== pctB) return (pctA - pctB) * dir
        return (a.total_paye - b.total_paye) * dir
      }
      return 0
    })
  }, [pelerinsFiltrés, sortColumn, sortOrder])

  // Raccourcis clavier PC : '/' focus recherche, ↑/↓ naviguer dans le tiroir Aperçu, Échap fermer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const inEditable = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      )

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !inEditable) {
        if (typeof window !== 'undefined' && window.innerWidth >= 768 && pcSearchInputRef.current) {
          e.preventDefault()
          pcSearchInputRef.current.focus()
          pcSearchInputRef.current.select()
        }
        return
      }

      if (!quickViewPelerin) return

      if (e.key === 'Escape') {
        e.preventDefault()
        setQuickViewPelerin(null)
        return
      }

      if (!inEditable && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const currentIdx = pelerinsTries.findIndex((item) => item.id === quickViewPelerin.id)
        if (currentIdx === -1) return
        const nextIdx = e.key === 'ArrowDown' ? currentIdx + 1 : currentIdx - 1
        if (nextIdx >= 0 && nextIdx < pelerinsTries.length) {
          e.preventDefault()
          setQuickViewPelerin(pelerinsTries[nextIdx])
          setQuickPaymentMontant('')
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [quickViewPelerin, pelerinsTries])

  const deviseCounts = useMemo(() => countByCurrency(pelerins), [pelerins])
  const packageByCurrency = useMemo(() => groupTotalsByCurrency(pelerinsFiltrés, p => p.prix_package || 0), [pelerinsFiltrés])
  const payeByCurrency = useMemo(() => groupTotalsByCurrency(pelerinsFiltrés, p => p.total_paye || 0), [pelerinsFiltrés])
  const resteByCurrency = useMemo(() => groupTotalsByCurrency(pelerinsFiltrés, p => Math.max(0, (p.prix_package || 0) - (p.total_paye || 0))), [pelerinsFiltrés])
  const activeCurrenciesInFiltered = useMemo(
    () => HAJJ_CURRENCIES.filter(c => pelerinsFiltrés.some(p => p.devise === c.code)),
    [pelerinsFiltrés]
  )
  const totalPackage = deviseFilter === 'ALL' ? 0 : packageByCurrency[deviseFilter]
  const totalPaye = deviseFilter === 'ALL' ? 0 : payeByCurrency[deviseFilter]
  const nbComplets = pelerinsFiltrés.filter(p => getPaiementStatut(p) === 'complet').length
  const nbGouv = pelerinsFiltrés.filter(p => p.sur_plateforme_gouv).length

  const hasActiveFilters = !!selectedFilterValue || deviseFilter !== 'ALL' || statutPaiementFilter !== 'all' || plateformeFilter !== 'all' || hotelFilter !== 'all' || !!searchTerm

  const activeFilterCount = [
    selectedFilterValue ? 1 : 0,
    deviseFilter !== 'ALL' ? 1 : 0,
    statutPaiementFilter !== 'all' ? 1 : 0,
    plateformeFilter !== 'all' ? 1 : 0,
    hotelFilter !== 'all' ? 1 : 0,
  ].reduce((a, b) => a + b, 0)

  const handleFilterTypeClick = (type: FilterType) => {
    if (activeFilterType === type) {
      setActiveFilterType(null)
      setSelectedFilterValue(null)
    } else {
      setActiveFilterType(type)
      setSelectedFilterValue(null)
    }
  }

  const MOBILE_PAGE_SIZE = 30
  const [mobileVisibleCount, setMobileVisibleCount] = useState<number>(() => {
    if (typeof window === 'undefined') return MOBILE_PAGE_SIZE
    try {
      const saved = sessionStorage.getItem('liste_pelerins_visible_count')
      if (saved) {
        sessionStorage.removeItem('liste_pelerins_visible_count')
        const parsed = parseInt(saved, 10)
        if (!Number.isNaN(parsed) && parsed > MOBILE_PAGE_SIZE) return parsed
      }
    } catch { /* ignore */ }
    return MOBILE_PAGE_SIZE
  })
  const loadMoreRef = useRef<HTMLDivElement | null>(null)
  const didMountVisibleResetRef = useRef(false)

  useEffect(() => {
    if (!didMountVisibleResetRef.current) {
      didMountVisibleResetRef.current = true
      return
    }
    setMobileVisibleCount(MOBILE_PAGE_SIZE)
  }, [searchTerm, deviseFilter, statutPaiementFilter, plateformeFilter, hotelFilter, selectedFilterValue, activeFilterType, sortOrder, selectedYear])

  useEffect(() => {
    const sentinel = loadMoreRef.current
    if (!sentinel || mobileVisibleCount >= pelerinsFiltrés.length) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setMobileVisibleCount(prev => Math.min(prev + MOBILE_PAGE_SIZE, pelerinsFiltrés.length))
        }
      },
      { rootMargin: '250px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [mobileVisibleCount, pelerinsFiltrés.length])

  const mobileVisiblePelerins = useMemo(
    () => pelerinsFiltrés.slice(0, mobileVisibleCount),
    [pelerinsFiltrés, mobileVisibleCount]
  )

  const handlePersistScroll = () => {
    sessionStorage.setItem('liste_pelerins_scroll_y', window.scrollY.toString())
    sessionStorage.setItem('liste_pelerins_visible_count', String(mobileVisibleCount))
  }

  const startCardLongPress = (pId: string, e: React.TouchEvent) => {
    if (selectMode) return
    const touch = e.touches[0]
    if (!touch) return
    longPressTriggeredRef.current = false
    longPressOriginRef.current = { x: touch.clientX, y: touch.clientY }
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
    longPressTimerRef.current = setTimeout(() => {
      longPressTimerRef.current = null
      longPressTriggeredRef.current = true
      setSelectMode(true)
      setSelectedIds(prev => {
        const next = new Set(prev)
        next.add(pId)
        return next
      })
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try { navigator.vibrate(12) } catch { /* ignore */ }
      }
    }, 420)
  }

  const moveCardLongPress = (e: React.TouchEvent) => {
    if (!longPressOriginRef.current || !longPressTimerRef.current) return
    const touch = e.touches[0]
    if (!touch) return
    const dx = touch.clientX - longPressOriginRef.current.x
    const dy = touch.clientY - longPressOriginRef.current.y
    if (Math.hypot(dx, dy) > 10) {
      cancelCardLongPress()
    }
  }

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }, [])

  const toggleSelectAll = useCallback(() => {
    setSelectedIds(prev => {
      if (prev.size === pelerinsFiltrés.length) {
        return new Set()
      } else {
        return new Set(pelerinsFiltrés.map(p => p.id))
      }
    })
  }, [pelerinsFiltrés])

  // 🎯 CORRECTION DE L'ERREUR DE RE-RENDER INFINI
  const handleToggleSelectMode = useCallback(() => {
    setSelectMode(prev => !prev)
    setSelectedIds(new Set())
  }, [])

  const clearAllFilters = () => {
    setActiveFilterType(null)
    setSelectedFilterValue(null)
    setDeviseFilter('ALL')
    setStatutPaiementFilter('all')
    setPlateformeFilter('all')
    setHotelFilter('all')
    setSearchTerm('')
  }

  const handleGeneratePDF = (options: PelerinPdfOptions) => {
    const toExport = selectedIds.size > 0
      ? pelerinsFiltrés.filter(p => selectedIds.has(p.id))
      : pelerinsFiltrés
    const exportTitle = selectedIds.size > 0
      ? `Sélection de pèlerins (${toExport.length})`
      : 'Liste des pèlerins'
    setShowPdfModal(false)
    generateAndPrintPelerinListPDF({
      items: toExport,
      title: exportTitle,
      campagne: selectedYear,
      branding: agencyBranding,
      options,
      canViewAmounts,
      numberMap: pelerinNumberMap,
    })
  }

  const handleToggleQuickField = async (field: 'vacciné' | 'visite_medicale' | 'formation_suivie' | 'visa_obtenu') => {
    if (!quickViewPelerin) return
    const nextVal = !quickViewPelerin[field] ? 1 : 0
    try {
      const { data, error } = await supabase
        .from('pelerins')
        .update({ [field]: nextVal })
        .eq('id', quickViewPelerin.id)
        .select('id')
      requireSupabaseRows(data, error, 'mise à jour du dossier')
      await db.execute(`UPDATE pelerins SET ${field} = ? WHERE id = ?`, [nextVal, quickViewPelerin.id])
      setQuickViewPelerin({ ...quickViewPelerin, [field]: nextVal })
    } catch (err) {
      console.error(err)
      showToast("Erreur lors de la mise à jour.", 'error')
    }
  }

  const handleUpdateNotesQuick = async (notesVal: string) => {
    if (!quickViewPelerin) return
    try {
      const notes = notesVal.trim() || null
      const { data, error } = await supabase
        .from('pelerins')
        .update({ notes })
        .eq('id', quickViewPelerin.id)
        .select('id')
      requireSupabaseRows(data, error, 'mise à jour des notes')
      await db.execute(`UPDATE pelerins SET notes = ? WHERE id = ?`, [notes, quickViewPelerin.id])
      setQuickViewPelerin({ ...quickViewPelerin, notes: notesVal })
    } catch (err) {
      console.error(err)
    }
  }

  const handleQuickChangeDevise = async (nextDevise: HajjCurrency) => {
    if (!quickViewPelerin || quickViewPelerin.devise === nextDevise) return
    setQuickViewUpdating(true)
    try {
      const { data, error } = await supabase
        .from('pelerins')
        .update({ devise: nextDevise })
        .eq('id', quickViewPelerin.id)
        .select('id')
      requireSupabaseRows(data, error, 'mise à jour de la devise')
      await supabase.from('pelerin_payments').update({ devise: nextDevise }).eq('pelerin_id', quickViewPelerin.id)
      await db.execute('UPDATE pelerins SET devise = ? WHERE id = ?', [nextDevise, quickViewPelerin.id]).catch(() => {})
      await db.execute('UPDATE pelerin_payments SET devise = ? WHERE pelerin_id = ?', [nextDevise, quickViewPelerin.id]).catch(() => {})
      setQuickViewPelerin({ ...quickViewPelerin, devise: nextDevise })
      showToast('Devise mise à jour')
    } catch (err) {
      console.error(err)
      showToast("Erreur lors du changement de devise.", 'error')
    } finally {
      setQuickViewUpdating(false)
    }
  }

  const handleQuickAddPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickViewPelerin) return
    const cleaned = quickPaymentMontant.replace(/\D/g, '')
    const amount = Number(cleaned)
    if (!amount || amount <= 0) return

    setQuickViewUpdating(true)
    try {
      const nextTotal = (quickViewPelerin.total_paye || 0) + amount
      const payment = {
        id: crypto.randomUUID(),
        pelerin_id: quickViewPelerin.id,
        amount,
        devise: quickViewPelerin.devise,
        payment_date: new Date().toISOString().slice(0, 10),
        payment_mode: 'ESPECES',
        notes: 'Versement rapide',
        recorded_by_name: workProfile?.name?.trim() || null,
        recorded_by_role: workProfile?.profile_type || null,
        created_at: new Date().toISOString(),
      }
      const { error: paymentError } = await supabase.from('pelerin_payments').insert(payment)
      if (paymentError) throw paymentError
      const { data: updatedRows, error: updateError } = await supabase
        .from('pelerins')
        .update({ total_paye: nextTotal })
        .eq('id', quickViewPelerin.id)
        .select('id')
      requireSupabaseRows(updatedRows, updateError, 'mise à jour du total payé')

      await db.execute(
        `INSERT OR REPLACE INTO pelerin_payments (id, pelerin_id, amount, devise, payment_date, payment_mode, notes, recorded_by_name, recorded_by_role, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [payment.id, payment.pelerin_id, payment.amount, payment.devise, payment.payment_date, payment.payment_mode, payment.notes, payment.recorded_by_name, payment.recorded_by_role, payment.created_at]
      )
      await db.execute(`UPDATE pelerins SET total_paye = ? WHERE id = ?`, [nextTotal, quickViewPelerin.id])
      setQuickViewPelerin({ ...quickViewPelerin, total_paye: nextTotal })
      setQuickPaymentMontant('')
      showToast('Versement enregistré avec succès')

      // Notification temps réel + Push à la Direction (PC & téléphone)
      void notifyDirectorActivity({
        kind: 'payment',
        subjectName: `${quickViewPelerin.prenom || ''} ${quickViewPelerin.nom_complet || ''}`.trim() || 'Pèlerin',
        amountLabel: formatHajjMoney(amount, quickViewPelerin.devise),
        detail: 'Espèces',
        url: `/hajj/pelerin?id=${quickViewPelerin.id}`,
        actorName: workProfile?.name,
        actorRole: workProfile?.profile_type,
      })
    } catch (err) {
      console.error(err)
      showToast("Erreur lors de l'enregistrement.", 'error')
    } finally {
      setQuickViewUpdating(false)
    }
  }

  const getInitiales = (p: Pelerin) => {
    const p1 = (p.prenom || '').trim().charAt(0).toUpperCase()
    const p2 = (p.nom_complet || '').trim().charAt(0).toUpperCase()
    return `${p1}${p2}` || 'P'
  }

  return (
    <div className="min-h-screen bg-slate-50 md:px-6 md:py-10">
      <div className="max-w-7xl mx-auto">

        {/* ── TOAST NATIF FLOTTANT (centré sur tout l'écran) ── */}
        {toast && (
          <div
            className="fixed inset-x-0 z-[10001] pointer-events-none flex justify-center px-4"
            style={{ top: 'max(0.85rem, calc(env(safe-area-inset-top) + 0.5rem))' }}
          >
            <div
              onClick={() => setToast(null)}
              className={`pointer-events-auto inline-flex items-center justify-center gap-2 max-w-full sm:max-w-md px-4 py-2.5 rounded-full shadow-xl border text-xs font-bold cursor-pointer animate-in fade-in slide-in-from-top-2 duration-200 ${
                toast.type === 'error'
                  ? 'bg-rose-600 text-white border-rose-500'
                  : 'bg-slate-900 text-white border-slate-700'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle size={15} className="shrink-0 text-white" />
              ) : (
                <CheckCircle2 size={15} className="shrink-0 text-emerald-400" />
              )}
              <span className="truncate">{toast.text}</span>
            </div>
          </div>
        )}

        {/* ── BANNIÈRE STATUT DU TÉLÉCHARGEMENT ZIP ── */}
        {isDownloadingZip && (
          <div className="fixed bottom-24 md:bottom-5 left-4 right-4 md:left-auto md:right-5 z-[10000] bg-slate-900 text-white px-5 py-4 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom duration-200">
            <Loader2 className="animate-spin text-blue-400 shrink-0" size={20} />
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-wider">Téléchargement en cours</p>
              <p className="text-[11px] text-slate-300 font-medium truncate">{zipProgress}</p>
            </div>
          </div>
        )}

        {/* ── FEUILLE APERÇU NATIVE (Style uniforme Apple / Revolut, verrou scroll strict) ── */}
        {quickViewPelerin && (() => {
          const qvPhoto = quickViewPelerin.photo_url ? getPassportPublicUrl(quickViewPelerin.photo_url) : null
          const qvPrix = Number(quickViewPelerin.prix_package || 0)
          const qvPaye = Number(quickViewPelerin.total_paye || 0)
          const qvReste = Math.max(0, qvPrix - qvPaye)
          const qvPct = qvPrix > 0 ? Math.min(100, Math.round((qvPaye / qvPrix) * 100)) : qvPaye > 0 ? 100 : 0
          const qvStatut = getPaiementStatut(quickViewPelerin)
          const qvNum = pelerinNumberMap.get(quickViewPelerin.id)
          const qvFullName = `${quickViewPelerin.prenom || ''} ${quickViewPelerin.nom_complet || ''}`.trim()
          const quickPresets =
            quickViewPelerin.devise === 'FCFA'
              ? [
                  { label: '+100k', value: 100000 },
                  { label: '+500k', value: 500000 },
                  ...(qvReste > 0 ? [{ label: 'Solder', value: qvReste }] : []),
                ]
              : [
                  { label: '+100', value: 100 },
                  { label: '+500', value: 500 },
                  ...(qvReste > 0 ? [{ label: 'Solder', value: qvReste }] : []),
                ]

          const formalites: Array<{
            key: 'vacciné' | 'visite_medicale' | 'formation_suivie' | 'visa_obtenu'
            label: string
            doneLabel: string
            pendingLabel: string
            icon: typeof Syringe
            checked: boolean
            activeBg: string
          }> = [
            {
              key: 'vacciné',
              label: 'Vaccination',
              doneLabel: 'Effectuée',
              pendingLabel: 'En attente',
              icon: Syringe,
              checked: Boolean(quickViewPelerin.vacciné),
              activeBg: 'bg-emerald-500',
            },
            {
              key: 'visite_medicale',
              label: 'Visite médicale',
              doneLabel: 'Validée',
              pendingLabel: 'En attente',
              icon: UserCheck,
              checked: Boolean(quickViewPelerin.visite_medicale),
              activeBg: 'bg-emerald-500',
            },
            {
              key: 'formation_suivie',
              label: 'Formation Hajj',
              doneLabel: 'Suivie',
              pendingLabel: 'À planifier',
              icon: BookOpen,
              checked: Boolean(quickViewPelerin.formation_suivie),
              activeBg: 'bg-blue-600',
            },
            {
              key: 'visa_obtenu',
              label: 'Visa Arabie Saoudite',
              doneLabel: 'Délivré',
              pendingLabel: 'En cours',
              icon: Globe,
              checked: Boolean(quickViewPelerin.visa_obtenu),
              activeBg: 'bg-blue-600',
            },
          ]

          const qvIndex = pelerinsTries.findIndex((item) => item.id === quickViewPelerin.id)
          const qvPrev = qvIndex > 0 ? pelerinsTries[qvIndex - 1] : null
          const qvNext = qvIndex >= 0 && qvIndex < pelerinsTries.length - 1 ? pelerinsTries[qvIndex + 1] : null
          const qvScanUrl = quickViewPelerin.document_url ? getPassportPublicUrl(quickViewPelerin.document_url) : null

          return (
            <div className="fixed inset-0 z-[9999] flex items-end md:items-center justify-center p-0 md:p-4">
              <div
                ref={qvSwipe.backdropRef}
                onClick={qvSwipe.closeWithAnimation}
                className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs animate-in fade-in duration-150"
              />
              <div
                ref={qvSwipe.sheetRef}
                {...qvSwipe.swipeHandlers}
                style={{ willChange: 'transform' }}
                className="relative z-10 bg-white rounded-t-[2rem] md:rounded-3xl shadow-2xl w-full md:max-w-[460px] overflow-hidden border-t md:border border-slate-200/90 flex flex-col max-h-[92dvh] md:max-h-[88vh] animate-in slide-in-from-bottom md:zoom-in-95 duration-200"
                onClick={(e) => e.stopPropagation()}
              >
                <NativeSheetGrabber grabberRef={qvSwipe.grabberRef} className="md:hidden" />
                {/* Barre PC Précédent / Suivant (enchaînement rapide clavier ↑ ↓) */}
                <div className="hidden md:flex items-center justify-between px-5 py-2.5 bg-slate-50 border-b border-slate-100 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!qvPrev}
                      onClick={() => {
                        if (!qvPrev) return
                        setQuickViewPelerin(qvPrev)
                        setQuickPaymentMontant('')
                      }}
                      title="Pèlerin précédent (↑)"
                      className="h-7 px-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft size={13} /> Préc.
                    </button>
                    <button
                      type="button"
                      disabled={!qvNext}
                      onClick={() => {
                        if (!qvNext) return
                        setQuickViewPelerin(qvNext)
                        setQuickPaymentMontant('')
                      }}
                      title="Pèlerin suivant (↓)"
                      className="h-7 px-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      Suiv. <ChevronRight size={13} />
                    </button>
                    {qvIndex >= 0 && (
                      <span className="text-[11px] font-bold text-slate-400 tabular-nums ml-1">
                        {qvIndex + 1} / {pelerinsTries.length}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {qvScanUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewLightbox({
                            src: qvScanUrl,
                            title: `Passeport — ${qvFullName}`,
                            fileName: `${qvFullName || 'Pelerin'} - Passeport.jpg`,
                          })
                        }
                        className="h-7 px-2.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <FileCheck size={12} /> Passeport
                      </button>
                    )}
                    <span className="text-[10px] font-bold text-slate-400">↑ ↓ · Échap</span>
                  </div>
                </div>

                {/* En-tête blanc natif glissable vers le bas */}
                <div
                  {...getSheetDragHandlers(() => setQuickViewPelerin(null))}
                  className="bg-white px-5 pt-2.5 pb-4 border-b border-slate-100 shrink-0 touch-none md:touch-auto"
                >
                  <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3.5 md:hidden" />

                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!qvPhoto) return
                          hapticTap()
                          setPreviewLightbox({
                            src: qvPhoto,
                            title: qvFullName,
                            fileName: `${qvFullName || 'Pelerin'} - Photo.jpg`,
                          })
                        }}
                        className="relative shrink-0 cursor-pointer"
                      >
                        <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center overflow-hidden">
                          {qvPhoto ? (
                            <img src={qvPhoto} alt={qvFullName} className="w-full h-full object-cover object-top" />
                          ) : (
                            <span className="font-black text-sm text-slate-600">{getInitiales(quickViewPelerin)}</span>
                          )}
                        </div>
                        {qvNum != null && (
                          <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[9px] font-black leading-none">
                            #{qvNum}
                          </span>
                        )}
                      </button>

                      <div className="min-w-0">
                        <h3 className="font-black text-[16px] text-slate-950 leading-tight truncate">
                          {qvFullName}
                        </h3>
                        <p className="text-[11.5px] font-mono font-semibold text-slate-500 mt-0.5 truncate">
                          {quickViewPelerin.num_passeport || 'Sans passeport'}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              quickViewPelerin.sur_plateforme_nusuk
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                quickViewPelerin.sur_plateforme_nusuk ? 'bg-blue-600' : 'bg-slate-300'
                              }`}
                            />
                            Nusuk
                          </span>
                          {quickViewPelerin.telephone_pelerin && (
                            <span className="text-[10.5px] font-semibold text-slate-400 truncate">
                              {quickViewPelerin.telephone_pelerin}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        hapticTap()
                        setQuickViewPelerin(null)
                      }}
                      aria-label="Fermer"
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition cursor-pointer shrink-0"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* 3 actions circulaires rapides uniformes */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {quickViewPelerin.telephone_pelerin ? (
                      <a
                        href={`tel:${quickViewPelerin.telephone_pelerin.replace(/[^\d+]/g, '')}`}
                        onClick={() => hapticTap()}
                        className="h-10 rounded-2xl bg-slate-50 border border-slate-200/80 active:scale-[0.97] text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                      >
                        <Phone size={14} className="text-blue-600" />
                        <span>Appeler</span>
                      </a>
                    ) : (
                      <div className="h-10 rounded-2xl bg-slate-50 border border-slate-100 text-slate-300 text-xs font-bold flex items-center justify-center gap-1.5">
                        <Phone size={14} />
                        <span>Appeler</span>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!quickViewPelerin.telephone_pelerin}
                      onClick={() => {
                        hapticTap()
                        const target = quickViewPelerin
                        setQuickViewPelerin(null)
                        setWaTemplatePelerin(target)
                      }}
                      className="h-10 rounded-2xl bg-emerald-50 border border-emerald-200/80 active:scale-[0.97] text-emerald-700 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                    >
                      <MessageCircle size={14} />
                      <span>WhatsApp</span>
                    </button>

                    <Link
                      href={`/hajj/pelerin?id=${quickViewPelerin.id}`}
                      onClick={() => {
                        hapticTap()
                        setQuickViewPelerin(null)
                      }}
                      className="h-10 rounded-2xl bg-blue-50 border border-blue-200/80 active:scale-[0.97] text-blue-700 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                    >
                      <Eye size={14} />
                      <span>Dossier</span>
                    </Link>
                  </div>
                </div>

                {/* Corps scrollable isolé (overscroll-contain : ne fait JAMAIS scroller la liste derrière) */}
                <div className="flex-1 overflow-y-auto overscroll-contain bg-slate-50/70 px-5 py-4 space-y-4">
                  {/* Bloc Finance & Encaissement Express */}
                  {canViewAmounts && (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3.5 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Situation financière
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500 mt-0.5 tabular-nums">
                            Forfait {formatHajjMoney(qvPrix, quickViewPelerin.devise)}
                          </p>
                        </div>

                        <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-xl">
                          {HAJJ_CURRENCIES.map((cur) => (
                            <button
                              key={cur.code}
                              type="button"
                              disabled={quickViewUpdating}
                              onClick={() => {
                                hapticTap()
                                void handleQuickChangeDevise(cur.code)
                              }}
                              className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase transition cursor-pointer disabled:opacity-50 ${
                                quickViewPelerin.devise === cur.code
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-500'
                              }`}
                            >
                              {cur.shortLabel}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
                          <p className="text-[10px] font-bold text-slate-400 uppercase">Déjà payé</p>
                          <p className="text-sm font-black text-emerald-700 tabular-nums mt-0.5 truncate">
                            {formatHajjMoney(qvPaye, quickViewPelerin.devise)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2.5">
                          <p className="text-[10px] font-bold text-slate-400 uppercase">Reste dû</p>
                          <p className={`text-sm font-black tabular-nums mt-0.5 truncate ${qvReste > 0 ? 'text-slate-900' : 'text-emerald-600'}`}>
                            {qvReste > 0 ? formatHajjMoney(qvReste, quickViewPelerin.devise) : 'Soldé'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              qvStatut === 'complet' ? 'bg-emerald-500' : 'bg-blue-600'
                            }`}
                            style={{ width: `${qvPct}%` }}
                          />
                        </div>
                        <span className="text-[10.5px] font-black text-slate-500 tabular-nums shrink-0">
                          {qvPct}%
                        </span>
                      </div>

                      {/* Raccourcis rapides de montants + saisie encaissement */}
                      <div className="pt-2 border-t border-slate-100 space-y-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {quickPresets.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                hapticTap()
                                setQuickPaymentMontant(
                                  String(Math.round(preset.value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
                                )
                              }}
                              className="px-2.5 py-1 rounded-full bg-slate-100 active:bg-blue-100 text-slate-700 active:text-blue-700 text-[10.5px] font-extrabold transition cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>

                        <form onSubmit={handleQuickAddPayment} className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder={`Montant (${getHajjCurrencySymbol(quickViewPelerin.devise)})`}
                            value={quickPaymentMontant}
                            onChange={(e) =>
                              setQuickPaymentMontant(
                                e.target.value.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
                              )
                            }
                            className="flex-1 h-11 bg-slate-50 border border-slate-200 rounded-xl px-3 text-sm text-slate-900 font-bold outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                          <button
                            type="submit"
                            disabled={quickViewUpdating || !quickPaymentMontant}
                            className="px-4 h-11 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-black text-xs transition disabled:opacity-45 cursor-pointer shrink-0"
                          >
                            {quickViewUpdating ? '…' : '+ Verser'}
                          </button>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* Formalités en liste d'interrupteurs natifs iOS */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                    <div className="px-4 py-2.5 border-b border-slate-100">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Suivi des formalités
                      </p>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {formalites.map((item) => {
                        const Icon = item.icon
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              hapticTap()
                              void handleToggleQuickField(item.key)
                            }}
                            className="w-full px-4 py-3 flex items-center justify-between gap-3 active:bg-slate-50 transition cursor-pointer text-left"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                  item.checked
                                    ? 'bg-blue-50 text-blue-600'
                                    : 'bg-slate-100 text-slate-400'
                                }`}
                              >
                                <Icon size={15} />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-900 leading-tight truncate">
                                  {item.label}
                                </p>
                                <p className="text-[10.5px] font-semibold text-slate-400 mt-0.5">
                                  {item.checked ? item.doneLabel : item.pendingLabel}
                                </p>
                              </div>
                            </div>

                            {/* Interrupteur glissant style natif */}
                            <span
                              className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                item.checked ? item.activeBg : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                                  item.checked ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Notes & Dictée vocale */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Notes & Consignes
                      </p>
                      <VoiceMicButton
                        onTranscript={(spoken) => {
                          const nextNotes = quickViewPelerin.notes
                            ? `${quickViewPelerin.notes.trim()} ${spoken}`
                            : spoken
                          setQuickViewPelerin({ ...quickViewPelerin, notes: nextNotes })
                          void handleUpdateNotesQuick(nextNotes)
                        }}
                        className="w-7 h-7 rounded-full"
                        size={13}
                        ariaLabel="Dicter une note"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={quickViewPelerin.notes || ''}
                      onChange={(e) => setQuickViewPelerin({ ...quickViewPelerin, notes: e.target.value })}
                      onBlur={(e) => handleUpdateNotesQuick(e.target.value)}
                      placeholder="Ajouter une observation médicale, régime ou consigne…"
                      className="w-full p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-800 font-medium text-xs outline-none focus:bg-white focus:border-blue-600 resize-none transition"
                    />
                  </div>
                </div>

                {/* Pied épuré : ouvrir fiche + bouton Fermer zone pouce */}
                <div
                  className="px-5 pt-3 border-t border-slate-100 bg-white shrink-0 space-y-2"
                  style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
                >
                  <Link
                    href={`/hajj/pelerin?id=${quickViewPelerin.id}`}
                    onClick={() => {
                      hapticTap()
                      setQuickViewPelerin(null)
                    }}
                    className="w-full h-12 rounded-2xl bg-slate-950 hover:bg-blue-600 active:scale-[0.99] text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-xs"
                  >
                    <span>Ouvrir la fiche complète</span>
                    <ChevronRight size={15} />
                  </Link>
                  <button
                    type="button"
                    onClick={qvSwipe.closeWithAnimation}
                    className="md:hidden w-full h-11 rounded-2xl bg-slate-100 border border-slate-200/70 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                  >
                    <X size={15} />
                    <span>Fermer</span>
                  </button>
                </div>
              </div>
            </div>
          )
        })()}

        {/* ── MODAL DE SUPPRESSION (Bottom Sheet mobile / Modale PC) ── */}
        {showDeleteConfirm && (
          <div className="fixed inset-0 z-[9999] md:z-50 flex items-end md:items-center justify-center p-0 md:p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setShowDeleteConfirm(false)} />
            <div
              className="relative bg-white rounded-t-[2rem] md:rounded-2xl shadow-xl w-full md:max-w-sm overflow-hidden border border-slate-200 animate-in slide-in-from-bottom md:zoom-in-95 duration-200 transition-transform"
              style={sheetDragY > 0 ? { transform: `translateY(${sheetDragY}px)`, transition: 'none' } : undefined}
            >
              <div
                {...getSheetDragHandlers(() => setShowDeleteConfirm(false))}
                className="bg-slate-900 px-5 pt-3 pb-4 md:px-6 md:py-5 touch-none md:touch-auto"
              >
                <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto mb-3 md:hidden" />
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-white/10 rounded-xl flex items-center justify-center">
                    <Trash2 size={18} className="text-white" />
                  </div>
                  <div>
                    <h2 className="text-white font-black text-base sm:text-lg">Confirmer la suppression</h2>
                    <p className="text-slate-300 text-xs sm:text-sm font-medium">
                      {selectedIds.size} pèlerin{selectedIds.size > 1 ? 's' : ''} sélectionné{selectedIds.size > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-6 space-y-4">
                <p className="text-sm text-slate-700 font-semibold">
                  Êtes-vous sûr de vouloir supprimer {selectedIds.size} pèlerin{selectedIds.size > 1 ? 's' : ''} ? Cette action est irréversible.
                </p>

                <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3">
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    disabled={deleting}
                    className="flex-1 h-12 md:h-auto md:py-2.5 rounded-2xl md:rounded-xl border border-slate-200 text-slate-700 font-black text-sm hover:bg-slate-50 transition cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleDeleteSelected}
                    disabled={deleting}
                    className="flex-1 h-12 md:h-auto md:py-2.5 rounded-2xl md:rounded-xl bg-rose-600 md:bg-slate-900 text-white font-black text-sm flex items-center justify-center gap-2 hover:bg-slate-800 transition disabled:opacity-60 cursor-pointer"
                  >
                    {deleting ? (
                      <><Loader2 size={16} className="animate-spin" /> Suppression...</>
                    ) : (
                      <><Trash2 size={16} /> Supprimer</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL EXPORT PDF UNIFIÉE (même canevas & options que la page d'accueil) ── */}
        <PelerinPdfModal
          isOpen={showPdfModal}
          onClose={() => setShowPdfModal(false)}
          onConfirm={handleGeneratePDF}
          title={selectedIds.size > 0 ? 'Sélection de pèlerins' : 'Liste des pèlerins'}
          count={selectedIds.size > 0 ? selectedIds.size : pelerinsFiltrés.length}
          campagneLabel={selectedYear === 'all' ? 'Toutes les campagnes' : `Campagne Hajj ${selectedYear}`}
          nomAgence={agencyBranding.nom_agence}
          canViewAmounts={canViewAmounts}
        />

        {/* ── MODAL EXPORT PASSEPORTS & PHOTOS (ZIP ou Direct, Photos ID, Dossiers) ── */}
        <PelerinDocsExportModal
          isOpen={showDocsExportModal}
          onClose={() => setShowDocsExportModal(false)}
          onConfirm={handleConfirmDocsExport}
          items={
            selectedIds.size > 0
              ? pelerinsFiltrés.filter(p => selectedIds.has(p.id))
              : pelerinsFiltrés
          }
          campagneLabel={selectedYear === 'all' ? 'Toutes les campagnes' : `Campagne Hajj ${selectedYear}`}
          nomAgence={agencyBranding.nom_agence}
          busy={isDownloadingZip}
        />

        <WhatsAppTemplatesSheet
          open={Boolean(waTemplatePelerin)}
          onClose={() => setWaTemplatePelerin(null)}
          pelerin={waTemplatePelerin}
          agencyName={agencyBranding.nom_agence}
        />

        <NativeImageLightbox
          open={Boolean(previewLightbox)}
          src={previewLightbox?.src ?? null}
          title={previewLightbox?.title}
          fileName={previewLightbox?.fileName}
          onClose={() => setPreviewLightbox(null)}
        />

        {/* =================================================================== */}
        {/* 📱 VERSION MOBILE NATIVE — APPROCHE ÉTAT GÉNÉRAL (`md:hidden`)      */}
        {/* =================================================================== */}
        <div className="md:hidden pb-32 bg-slate-50 min-h-screen">
          {/* 1. EN-TÊTE FLOTTANT STYLE iOS : complet en haut, puis uniquement les bulles icônes au défilement */}
          <div
            className={`px-5 sticky top-0 z-40 transition-all duration-200 ${
              mobileTopScrolled
                ? 'bg-transparent border-b border-transparent py-2 pointer-events-none'
                : 'bg-white border-b border-slate-100 pt-4 pb-3.5'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div
                className={`min-w-0 transition-all duration-200 ${
                  mobileTopScrolled
                    ? 'opacity-0 -translate-y-1.5 pointer-events-none'
                    : 'opacity-100 translate-y-0'
                }`}
              >
                <h1 className="text-2xl font-black text-blue-600 tracking-tight leading-none">
                  Dossiers
                </h1>
                <p className="text-xs font-semibold text-slate-400 mt-1 truncate">
                  {selectedYear === 'all' ? 'Toutes campagnes' : `Campagne ${selectedYear}`} •{' '}
                  {hasActiveFilters ? `${pelerinsFiltrés.length}/${pelerins.length}` : pelerins.length}{' '}
                  pèlerin{pelerins.length > 1 ? 's' : ''}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
                <button
                  type="button"
                  onClick={handleToggleSelectMode}
                  aria-label="Sélection multiple"
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
                    selectMode
                      ? mobileTopScrolled
                        ? 'ap-float-icon-primary'
                        : 'bg-slate-900 text-white shadow-xs'
                      : mobileTopScrolled
                        ? 'ap-float-icon'
                        : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <CheckSquare size={17} />
                </button>

                <button
                  type="button"
                  onClick={() => setMobileExportSheetOpen(true)}
                  aria-label="Exporter"
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 cursor-pointer ${
                    mobileTopScrolled ? 'ap-float-icon' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Download size={17} />
                </button>

                <Link
                  href="/hajj/ajouter-pelerin"
                  aria-label="Nouveau pèlerin"
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 active:scale-90 ${
                    mobileTopScrolled
                      ? 'ap-float-icon-primary'
                      : 'bg-slate-900 text-white shadow-sm'
                  }`}
                >
                  <Plus size={19} strokeWidth={2.5} />
                </Link>
              </div>
            </div>
          </div>

          {/* 2. CORPS DE PAGE AÉRÉ (z-0 isolé pour passer strictement sous l'en-tête fixe au scroll) */}
          <MobilePullToRefresh
            onRefresh={async () => {
              router.refresh()
              await new Promise((r) => setTimeout(r, 350))
            }}
            label="Actualisation des pèlerins..."
          />
          <div className="relative z-0 px-5 pt-4 space-y-4">
            {/* Sélecteur de devise en 4 segments style Apple (teintes iOS douces au repos, vives au clic) */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => setDeviseFilter('ALL')}
                className={`h-9 rounded-xl text-xs font-black border flex items-center justify-center gap-1 transition active:scale-[0.97] cursor-pointer ${
                  deviseFilter === 'ALL'
                    ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-[0_3px_10px_-3px_rgba(0,122,255,0.55)]'
                    : 'bg-[#007AFF]/10 text-[#0066D6] border-[#007AFF]/20'
                }`}
              >
                <span>Tous</span>
                <span className={`text-[10px] tabular-nums ${deviseFilter === 'ALL' ? 'text-white/80' : 'text-[#0066D6]/70'}`}>
                  {pelerins.length}
                </span>
              </button>

              {HAJJ_CURRENCIES.map(cur => {
                const active = deviseFilter === cur.code
                const applePalette =
                  cur.code === 'FCFA'
                    ? {
                        active: 'bg-[#248A3D] text-white border-[#248A3D] shadow-[0_3px_10px_-3px_rgba(36,138,61,0.55)]',
                        idle: 'bg-[#34C759]/12 text-[#1D7A36] border-[#34C759]/25',
                        countIdle: 'text-[#1D7A36]/70',
                      }
                    : cur.code === 'EUR'
                    ? {
                        active: 'bg-[#5856D6] text-white border-[#5856D6] shadow-[0_3px_10px_-3px_rgba(88,86,214,0.55)]',
                        idle: 'bg-[#5856D6]/10 text-[#4846C2] border-[#5856D6]/20',
                        countIdle: 'text-[#4846C2]/70',
                      }
                    : {
                        active: 'bg-[#0E7C94] text-white border-[#0E7C94] shadow-[0_3px_10px_-3px_rgba(14,124,148,0.55)]',
                        idle: 'bg-[#30B0C7]/12 text-[#0C6E84] border-[#30B0C7]/25',
                        countIdle: 'text-[#0C6E84]/70',
                      }

                return (
                  <button
                    key={cur.code}
                    type="button"
                    onClick={() => setDeviseFilter(cur.code)}
                    className={`h-9 rounded-xl text-xs font-black border flex items-center justify-center gap-1 transition active:scale-[0.97] cursor-pointer ${
                      active ? applePalette.active : applePalette.idle
                    }`}
                  >
                    <span>{cur.shortLabel}</span>
                    <span className={`text-[10px] tabular-nums ${active ? 'text-white/80' : applePalette.countIdle}`}>
                      {deviseCounts[cur.code] ?? 0}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Bannière Synthèse & Actions en mode EMPILÉ 3D (glisser pour basculer, bleu nuit doux sans dégradé) */}
            {!loading && pelerinsFiltrés.length > 0 && (() => {
              const total = pelerinsFiltrés.length
              const singleCurrency = deviseFilter !== 'ALL' ? deviseFilter : (activeCurrenciesInFiltered.length === 1 ? activeCurrenciesInFiltered[0].code : null)
              const encaisseMulti = activeCurrenciesInFiltered.map(c => formatHajjMoney(payeByCurrency[c.code], c.code, { compact: true }))
              const resteMulti = activeCurrenciesInFiltered.map(c => formatHajjMoney(resteByCurrency[c.code], c.code, { compact: true }))
              const pctComplets = total > 0 ? Math.round((nbComplets / total) * 100) : 0
              const pctGouv = total > 0 ? Math.round((nbGouv / total) * 100) : 0
              const pctEncaisse = singleCurrency && packageByCurrency[singleCurrency] > 0
                ? Math.min(100, Math.round((payeByCurrency[singleCurrency] / packageByCurrency[singleCurrency]) * 100))
                : null

              const nbNusuk = pelerinsFiltrés.filter(p => Boolean(p.sur_plateforme_nusuk)).length
              const nbAvecHotel = pelerinsFiltrés.filter(p => Boolean(p.hotel_mecque?.trim() || p.hotel_medine?.trim())).length
              const exportTargetCount = selectedIds.size > 0 ? selectedIds.size : total

              const deckCards = [
                {
                  id: 'tresorerie',
                  label: 'Synthèse',
                  bgClass: 'bg-[#1E3A5F]', // Bleu Prusse architectural
                  content: (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-[10px] font-black uppercase tracking-wider text-white/65">
                              Total encaissé
                            </p>
                            {canViewAmounts && (
                              <button
                                type="button"
                                onClick={handleToggleGlobalAmounts}
                                aria-label={globalAmountsVisible ? 'Masquer les montants' : 'Afficher les montants'}
                                className="w-5 h-5 rounded-full bg-white/15 border border-white/20 flex items-center justify-center text-white/90 active:scale-90 transition-transform cursor-pointer"
                              >
                                {globalAmountsVisible ? <EyeOff size={11} /> : <Eye size={11} />}
                              </button>
                            )}
                          </div>
                          <p className="text-[1.4rem] leading-tight font-black tabular-nums tracking-tight text-white mt-0.5 truncate">
                            {!globalAmountsVisible
                              ? '•••••••'
                              : singleCurrency
                                ? formatHajjMoney(payeByCurrency[singleCurrency], singleCurrency, { compact: true })
                                : (encaisseMulti[0] || '0 F')}
                          </p>
                          {globalAmountsVisible && !singleCurrency && encaisseMulti.length > 1 && (
                            <p className="text-[10.5px] font-bold text-white/65 tabular-nums truncate">
                              {encaisseMulti.slice(1).join(' • ')}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-white/15 text-white shrink-0">
                          {singleCurrency ? HAJJ_CURRENCY_MAP[singleCurrency].shortLabel : 'Multi'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-white/15">
                        <div className="min-w-0">
                          <p className="text-[9.5px] text-white/65 font-semibold">Reste dû</p>
                          <p className="text-[11px] font-black text-white tabular-nums mt-0.5 truncate">
                            {!globalAmountsVisible
                              ? '••••••'
                              : singleCurrency
                                ? formatHajjMoney(resteByCurrency[singleCurrency], singleCurrency, { compact: true })
                                : (resteMulti[0] || '0 F')}
                          </p>
                        </div>
                        <div className="min-w-0 border-l border-white/15 pl-2">
                          <p className="text-[9.5px] text-white/65 font-semibold">Soldés</p>
                          <p className="text-[11px] font-black text-emerald-300 tabular-nums mt-0.5 truncate">
                            {nbComplets} ({pctComplets}%)
                          </p>
                        </div>
                        <div className="min-w-0 border-l border-white/15 pl-2">
                          <p className="text-[9.5px] text-white/65 font-semibold">
                            {singleCurrency ? 'Forfait' : 'Dossiers'}
                          </p>
                          <p className="text-[11px] font-black text-white/90 tabular-nums mt-0.5 truncate">
                            {singleCurrency
                              ? globalAmountsVisible
                                ? `${pctEncaisse ?? 0}% • ${formatHajjMoney(packageByCurrency[singleCurrency], singleCurrency, { compact: true })}`
                                : `${pctEncaisse ?? 0}% • ••••••`
                              : `${total} pèlerins`}
                          </p>
                        </div>
                      </div>
                    </>
                  ),
                },
                {
                  id: 'exports',
                  label: 'Exports',
                  bgClass: 'bg-[#2C3A47]', // Ardoise Basalte architectural
                  content: (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase tracking-wider text-white/65">
                            Téléchargements rapides
                          </p>
                          <p className="text-sm font-black text-white leading-snug mt-0.5 truncate">
                            Passeports, photos & listes
                          </p>
                        </div>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/15 text-white shrink-0 tabular-nums">
                          {exportTargetCount} dossier{exportTargetCount > 1 ? 's' : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15">
                        <button
                          type="button"
                          disabled={isDownloadingZip}
                          onClick={(e) => {
                            e.stopPropagation()
                            openDocsExportModal()
                          }}
                          className="h-11 px-2 rounded-xl bg-white/14 active:bg-white/25 border border-white/15 text-white flex flex-col items-center justify-center gap-0.5 transition disabled:opacity-50 cursor-pointer"
                        >
                          {isDownloadingZip ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <FolderArchive size={14} />
                          )}
                          <span className="text-[10px] font-black leading-none">Docs/Photos</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setShowPdfModal(true)
                          }}
                          className="h-11 px-2 rounded-xl bg-white/14 active:bg-white/25 border border-white/15 text-white flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
                        >
                          <FileText size={14} />
                          <span className="text-[10px] font-black leading-none">Liste PDF</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            exporterExcel()
                          }}
                          className="h-11 px-2 rounded-xl bg-white/14 active:bg-white/25 border border-white/15 text-white flex flex-col items-center justify-center gap-0.5 transition cursor-pointer"
                        >
                          <FileSpreadsheet size={14} />
                          <span className="text-[10px] font-black leading-none">Excel</span>
                        </button>
                      </div>
                    </>
                  ),
                },
                {
                  id: 'logistique',
                  label: 'Actions',
                  bgClass: 'bg-[#1F3F3B]', // Vert Cèdre architectural
                  content: (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-black uppercase tracking-wider text-white/65">
                            Plateformes & logistique
                          </p>
                          <div className="flex items-center gap-3 mt-1 text-xs font-black text-white tabular-nums">
                            <span>Gouv {nbGouv}/{total}</span>
                            <span className="text-white/40">•</span>
                            <span>Nusuk {nbNusuk}/{total}</span>
                            <span className="text-white/40">•</span>
                            <span>Hôtels {nbAvecHotel}</span>
                          </div>
                        </div>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/15 text-white shrink-0 tabular-nums">
                          {pctGouv}%
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15">
                        <Link
                          href="/hajj/ajouter-pelerin"
                          onClick={(e) => e.stopPropagation()}
                          className="h-10 px-2 rounded-xl bg-white text-[#1F3F3B] font-black text-[10.5px] flex items-center justify-center gap-1 active:scale-95 transition"
                        >
                          <Plus size={13} strokeWidth={2.5} />
                          <span>Nouveau</span>
                        </Link>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleToggleSelectMode()
                          }}
                          className={`h-10 px-2 rounded-xl border text-[10.5px] font-black flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer ${
                            selectMode
                              ? 'bg-emerald-500 border-emerald-400 text-white'
                              : 'bg-white/14 border-white/15 text-white active:bg-white/25'
                          }`}
                        >
                          <CheckSquare size={12} />
                          <span>Sélection</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setMobileFilterSheetOpen(true)
                          }}
                          className="h-10 px-2 rounded-xl bg-white/14 active:bg-white/25 border border-white/15 text-white text-[10.5px] font-black flex items-center justify-center gap-1 active:scale-95 transition cursor-pointer"
                        >
                          <SlidersHorizontal size={12} />
                          <span>Filtres</span>
                        </button>
                      </div>
                    </>
                  ),
                },
              ]

              return (
                <div className="isolate relative z-0 w-[92%] max-w-[345px] mx-auto pt-0.5 pb-1">
                  {/* Pile 3D interactive (contexte z-index isolé : glisse toujours sous l'en-tête fixe) */}
                  <div
                    className="relative h-[132px] select-none"
                    onTouchStart={handleHeroDeckTouchStart}
                    onTouchMove={handleHeroDeckTouchMove}
                    onTouchEnd={handleHeroDeckTouchEnd}
                    onTouchCancel={handleHeroDeckTouchEnd}
                  >
                    {deckCards.map((card, idx) => {
                      const pos = (idx - heroSlideIndex + deckCards.length) % deckCards.length
                      const isFront = pos === 0
                      const isSecond = pos === 1

                      const layerStyle: React.CSSProperties = isFront
                        ? {
                            transform: `translate3d(${heroDragX}px, 0px, 0) rotate(${(heroDragX * 0.03).toFixed(2)}deg) scale(1)`,
                            zIndex: 3,
                            opacity: 1,
                            transition: heroDragX !== 0 ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                          }
                        : isSecond
                        ? {
                            transform: `translate3d(0px, ${heroDragX !== 0 ? Math.max(2, 9 - Math.abs(heroDragX) * 0.05) : 9}px, 0) scale(${heroDragX !== 0 ? Math.min(0.99, 0.945 + Math.abs(heroDragX) * 0.00035) : 0.945})`,
                            zIndex: 2,
                            opacity: 0.96,
                            transition: heroDragX !== 0 ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                          }
                        : {
                            transform: 'translate3d(0px, 17px, 0) scale(0.89)',
                            zIndex: 1,
                            opacity: 0.88,
                            transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease',
                          }

                      return (
                        <div
                          key={card.id}
                          style={layerStyle}
                          onClick={!isFront ? () => setHeroSlideIndex(idx) : undefined}
                          className={`absolute inset-x-0 top-0 h-[116px] ${card.bgClass} text-white rounded-2xl px-4 py-3 flex flex-col justify-between border border-white/15 ${
                            isFront
                              ? 'shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_16px_28px_-12px_rgba(15,23,42,0.48),0_4px_10px_-4px_rgba(15,23,42,0.22)]'
                              : 'shadow-[0_10px_20px_-12px_rgba(15,23,42,0.40)] cursor-pointer'
                          }`}
                        >
                          <div className={isFront ? 'h-full flex flex-col justify-between' : 'opacity-20 pointer-events-none h-full flex flex-col justify-between'}>
                            {card.content}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Contrôle segmenté natif avec curseur glissant GPU */}
                  <div className="flex justify-center pt-2.5">
                    <SlidingSegmentedControl
                      options={deckCards.map((c, idx) => ({
                        value: String(idx),
                        label: c.label,
                      }))}
                      value={String(heroSlideIndex)}
                      onChange={(val) => setHeroSlideIndex(Number(val))}
                      size="sm"
                    />
                  </div>
                </div>
              )
            })()}

            {/* Recherche neutre + Bouton Filtres avancés (style État Général) */}
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search
                  size={17}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="search"
                  enterKeyHint="search"
                  placeholder="Nom, passeport, tél, agence…"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-12 pl-11 pr-10 bg-white border border-slate-200/80 rounded-2xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-xs outline-none focus:border-slate-400 transition"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Effacer"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMobileFilterSheetOpen(true)}
                aria-label="Filtres avancés"
                className={`relative w-12 h-12 shrink-0 rounded-2xl border shadow-xs flex items-center justify-center active:scale-95 transition cursor-pointer ${
                  activeFilterCount > 0
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200/80'
                }`}
              >
                <SlidersHorizontal size={17} />
                {activeFilterCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>

            {/* Pills statut paiement + tri sur 1 seule ligne fluide (sans scrollbar) */}
            <div className="-mx-5 px-5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                className="h-9 px-3 rounded-full bg-white border border-slate-200/80 text-slate-700 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                {sortOrder === 'desc' ? (
                  <>
                    <ArrowDown size={12} className="text-blue-600" />
                    <span>Récents</span>
                  </>
                ) : (
                  <>
                    <ArrowUp size={12} className="text-emerald-600" />
                    <span>Premiers</span>
                  </>
                )}
              </button>

              {(['all', 'complet', 'partiel', 'non_paye'] as PaiementStatut[]).map(s => {
                const labels = {
                  all: `Tous (${pelerinsFiltrés.length})`,
                  complet: 'Soldés',
                  partiel: 'Partiels',
                  non_paye: 'Non payés',
                }
                const active = statutPaiementFilter === s
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatutPaiementFilter(s)}
                    className={`h-9 px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition active:scale-95 cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200/80'
                    }`}
                  >
                    {labels[s]}
                  </button>
                )
              })}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="h-9 px-3 rounded-full bg-rose-50 text-rose-600 border border-rose-200/80 text-xs font-black whitespace-nowrap shrink-0 flex items-center gap-1 active:scale-95 transition cursor-pointer"
                >
                  <X size={12} /> Effacer
                </button>
              )}
            </div>

            {/* Pills supprimables des filtres avancés actifs (1 tap pour retirer) */}
            {(plateformeFilter !== 'all' || hotelFilter !== 'all' || !!selectedFilterValue) && (
              <div className="-mx-5 px-5 flex items-center gap-2 overflow-x-auto no-scrollbar">
                {plateformeFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setPlateformeFilter('all')}
                    className="h-7 px-3 rounded-full bg-blue-50 text-blue-800 border border-blue-100 text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1 active:scale-95 transition cursor-pointer"
                  >
                    <span>
                      Plateforme : {plateformeFilter === 'gouv' ? 'Gouv' : plateformeFilter === 'nusuk' ? 'Nusuk' : plateformeFilter === 'both' ? 'Les deux' : 'Aucune'}
                    </span>
                    <X size={12} className="text-blue-600" />
                  </button>
                )}
                {hotelFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setHotelFilter('all')}
                    className="h-7 px-3 rounded-full bg-blue-50 text-blue-800 border border-blue-100 text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1 active:scale-95 transition cursor-pointer"
                  >
                    <span>Hôtel : {hotelFilter}</span>
                    <X size={12} className="text-blue-600" />
                  </button>
                )}
                {selectedFilterValue && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFilterValue(null)
                      setActiveFilterType(null)
                    }}
                    className="h-7 px-3 rounded-full bg-blue-50 text-blue-800 border border-blue-100 text-[11px] font-bold whitespace-nowrap shrink-0 flex items-center gap-1 active:scale-95 transition cursor-pointer"
                  >
                    <span>
                      {activeFilterType === 'date' ? 'Inscription'
                        : activeFilterType === 'date_depart' ? 'Départ'
                        : activeFilterType === 'date_retour' ? 'Retour'
                        : activeFilterType === 'reference' ? 'Réf.'
                        : activeFilterType === 'agence' ? 'Agence'
                        : activeFilterType === 'phone' ? 'Tél.'
                        : 'Filtre'} : {selectedFilterValue}
                    </span>
                    <X size={12} className="text-blue-600" />
                  </button>
                )}
              </div>
            )}

            {/* Liste des dossiers mobile épurée (cartes compactes légèrement surélevées + contour discret) */}
            {loading ? (
              <div className="space-y-2.5" aria-label="Chargement des dossiers">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-2xl border border-blue-950/15 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.10),0_1px_3px_rgba(15,23,42,0.06)] p-3 space-y-2 animate-pulse"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 shrink-0" />
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-3">
                          <div className="h-3.5 w-36 bg-slate-100 rounded-md" />
                          <div className="h-3 w-12 bg-slate-100 rounded-md" />
                        </div>
                        <div className="h-3 w-40 bg-slate-100 rounded-md" />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="h-3 w-32 bg-slate-100 rounded-md" />
                        <div className="h-3 w-20 bg-slate-100 rounded-md" />
                      </div>
                      <div className="w-28 h-1.5 bg-slate-100 rounded-full" />
                    </div>
                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-3 w-10 bg-slate-100 rounded" />
                        <div className="h-3 w-12 bg-slate-100 rounded" />
                      </div>
                      <div className="h-7 w-18 bg-slate-100 rounded-lg" />
                    </div>
                  </div>
                ))}
              </div>
            ) : pelerinsFiltrés.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-slate-200 py-14 px-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <Search size={22} />
                </div>
                <p className="text-sm font-black text-slate-800">Aucun pèlerin trouvé</p>
                <p className="text-xs text-slate-400 font-medium">
                  Ajustez votre recherche ou réinitialisez les filtres.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-black active:scale-95 transition cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {mobileVisiblePelerins.map((p) => {
                  const statut = getPaiementStatut(p)
                  const isSelected = selectedIds.has(p.id)
                  const photoUrl = p.photo_url ? getPassportPublicUrl(p.photo_url) : null
                  const fixedNumber = pelerinNumberMap.get(p.id) || '-'
                  const pct = Math.min(100, Math.round((p.total_paye / (p.prix_package || 1)) * 100) || 0)
                  const reste = Math.max(0, (p.prix_package || 0) - (p.total_paye || 0))

                  return (
                    <SwipeablePelerinRow
                      key={p.id}
                      disabled={selectMode}
                      hasPhone={Boolean(p.telephone_pelerin)}
                      onCall={() => {
                        if (p.telephone_pelerin) {
                          window.location.href = `tel:${p.telephone_pelerin.replace(/[^\d+]/g, '')}`
                        }
                      }}
                      onWhatsApp={() => setWaTemplatePelerin(p)}
                      onQuickPay={() => {
                        handlePersistScroll()
                        router.push(`/hajj/pelerin?id=${p.id}`)
                      }}
                    >
                    <div
                      onTouchStart={(e) => {
                        if (!selectMode) router.prefetch(`/hajj/pelerin?id=${p.id}`)
                        startCardLongPress(p.id, e)
                      }}
                      onTouchMove={moveCardLongPress}
                      onTouchEnd={cancelCardLongPress}
                      onTouchCancel={cancelCardLongPress}
                      onClick={() => {
                        if (longPressTriggeredRef.current) {
                          longPressTriggeredRef.current = false
                          return
                        }
                        if (selectMode) {
                          toggleSelect(p.id)
                        } else {
                          handlePersistScroll()
                          router.push(`/hajj/pelerin?id=${p.id}`)
                        }
                      }}
                      className={`bg-white rounded-2xl border px-3.5 py-3 space-y-2.5 transition select-none cursor-pointer active:scale-[0.99] ${
                        isSelected
                          ? 'border-blue-600 ring-1 ring-blue-600/20 bg-blue-50/20 shadow-xs'
                          : 'border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)]'
                      }`}
                    >
                      {/* Ligne 1 : Avatar + Identité + Montant payé (Option A minimaliste) */}
                      <div className="flex items-center gap-3">
                        {selectMode && (
                          <button
                            type="button"
                            onTouchStart={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleSelect(p.id)
                            }}
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition ${
                              isSelected
                                ? 'bg-blue-600 text-white'
                                : 'border-2 border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check size={12} strokeWidth={3} />}
                          </button>
                        )}

                        <div className="relative shrink-0">
                          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center font-black text-xs overflow-hidden border border-slate-200/70">
                            {photoUrl ? (
                              <img src={photoUrl} alt={p.nom_complet} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                            ) : (
                              <span>{getInitiales(p)}</span>
                            )}
                          </div>
                          <span className="absolute -bottom-1 -right-1 px-1 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[8.5px] font-black leading-none">
                            #{fixedNumber}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <h3 className="font-extrabold text-slate-900 text-[14px] leading-snug truncate">
                            {p.prenom} {p.nom_complet}
                          </h3>
                          <p className="text-[11px] font-mono text-slate-400 font-semibold truncate mt-0.5">
                            {p.num_passeport || 'Sans passeport'}
                          </p>
                        </div>

                        {canViewAmounts && (
                          <div className="text-right shrink-0">
                            {statut === 'complet' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-extrabold">
                                <Check size={10} strokeWidth={3} />
                                Soldé
                              </span>
                            ) : (
                              <p className="text-[12.5px] font-black text-slate-900 tabular-nums leading-tight">
                                {formatHajjMoney(p.total_paye, p.devise, { compact: true })}
                              </p>
                            )}
                            <div className="mt-1.5 ml-auto w-14 h-1 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  statut === 'complet'
                                    ? 'bg-emerald-500'
                                    : statut === 'partiel'
                                    ? 'bg-blue-600'
                                    : 'bg-slate-300'
                                }`}
                                style={{ width: `${Math.max(statut === 'non_paye' ? 0 : 8, pct)}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Ligne 2 : Nusuk uniquement + Reste dû discret | Aperçu + > */}
                      <div className="pt-2 border-t border-slate-100/90 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              p.sur_plateforme_nusuk
                                ? 'bg-blue-50 text-blue-700'
                                : 'bg-slate-100 text-slate-400'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                p.sur_plateforme_nusuk ? 'bg-blue-600' : 'bg-slate-300'
                              }`}
                            />
                            Nusuk
                          </span>

                          {canViewAmounts && reste > 0 && (
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums truncate">
                              Reste <strong className="font-extrabold text-slate-800">{formatHajjMoney(reste, p.devise, { compact: true })}</strong>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onTouchStart={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation()
                              hapticTap()
                              setQuickViewPelerin(p)
                            }}
                            className="h-7 px-2.5 rounded-full bg-slate-100 active:bg-slate-200 text-slate-600 text-[10.5px] font-bold flex items-center gap-1 transition cursor-pointer"
                          >
                            <Eye size={11} />
                            <span>Aperçu</span>
                          </button>
                          <ChevronRight size={15} className="text-slate-300 shrink-0" />
                        </div>
                      </div>
                    </div>
                    </SwipeablePelerinRow>
                  )
                })}

                {mobileVisibleCount < pelerinsFiltrés.length && (
                  <div ref={loadMoreRef} className="py-3 flex justify-center">
                    <Loader2 size={18} className="animate-spin text-slate-400" />
                  </div>
                )}

                <p className="text-center text-xs font-semibold text-slate-400 pt-1">
                  {mobileVisiblePelerins.length < pelerinsFiltrés.length
                    ? `${mobileVisiblePelerins.length} sur ${pelerinsFiltrés.length} pèlerins affichés`
                    : `${pelerinsFiltrés.length} pèlerin${pelerinsFiltrés.length > 1 ? 's' : ''} affiché${pelerinsFiltrés.length > 1 ? 's' : ''}`}
                  {hasActiveFilters && ` (sur ${pelerins.length})`}
                </p>
              </div>
            )}
          </div>

          {/* Bouton flottant discret "Retour en haut" (mobile uniquement) */}
          {showScrollTop && !selectMode && !anyMobileOverlayOpen && (
            <button
              type="button"
              aria-label="Retour en haut"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="fixed right-4 bottom-24 z-30 w-11 h-11 rounded-full bg-slate-900/90 text-white shadow-lg border border-white/10 flex items-center justify-center active:scale-90 transition cursor-pointer animate-in fade-in zoom-in-90 duration-150"
            >
              <ArrowUp size={18} strokeWidth={2.5} />
            </button>
          )}

          {/* Barre flottante sélection multiple mobile */}
          {selectMode && !anyMobileOverlayOpen && (
            <div className="fixed left-4 right-4 bottom-24 z-40 bg-slate-900 text-white rounded-2xl p-3 shadow-2xl border border-slate-800 space-y-2.5 animate-in slide-in-from-bottom duration-150">
              <div className="flex items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="flex items-center gap-2 text-xs font-black text-white cursor-pointer"
                >
                  {selectedIds.size === pelerinsFiltrés.length && pelerinsFiltrés.length > 0 ? (
                    <CheckSquare size={16} className="text-blue-400" />
                  ) : (
                    <Square size={16} className="text-slate-400" />
                  )}
                  <span>
                    {selectedIds.size > 0
                      ? `${selectedIds.size} sélectionné${selectedIds.size > 1 ? 's' : ''}`
                      : 'Tout sélectionner'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSelectMode}
                  className="text-xs font-bold text-slate-400 px-2 py-1 cursor-pointer"
                >
                  Annuler
                </button>
              </div>

              {selectedIds.size > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPdfModal(true)}
                    className="h-10 rounded-xl bg-blue-600 text-white text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                  >
                    <FileText size={14} /> PDF
                  </button>
                  <button
                    type="button"
                    onClick={openDocsExportModal}
                    disabled={isDownloadingZip}
                    className="h-10 rounded-xl bg-white/15 text-white text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition disabled:opacity-50 cursor-pointer"
                  >
                    <FolderArchive size={14} /> Docs
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="h-10 rounded-xl bg-rose-600 text-white text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                  >
                    <Trash2 size={14} /> Suppr.
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* =================================================================== */}
        {/* 💻 VERSION PC / TABLETTE (100% INCHANGÉE `hidden md:block`)         */}
        {/* =================================================================== */}
        <div className="hidden md:block">
        {/* ── HEADER ── */}
        <div className="flex flex-col gap-4 sm:gap-5 mb-6 sm:mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-900 tracking-tight">Dossiers</h1>
            <div className="flex items-center gap-3 mt-1.5 flex-wrap">
              <p className="text-slate-500 font-bold uppercase text-xs tracking-widest">{pelerins.length} pèlerins</p>
              {hasActiveFilters && (
                <span className="bg-blue-50 text-blue-700 text-[10px] font-black px-2 py-0.5 rounded-full border border-blue-200 flex items-center gap-1">
                  <Filter size={9} /> {pelerinsFiltrés.length} filtrés
                </span>
              )}
            </div>
          </div>

          {/* ── BOUTONS D'ACTION ── */}
          <div className="flex flex-wrap gap-2 items-center">
            <YearSelector />

            {/* 🎯 BOUTON TRI AVEC RESPECT DES NUMÉROS FIXES */}
            <button
              onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
              className="flex items-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-3.5 rounded-xl font-bold text-xs sm:text-sm bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 transition shadow-xs cursor-pointer"
              title={sortOrder === 'desc' ? "Affichage : Récents d'abord" : "Affichage : Premiers inscrits d'abord"}
            >
              {sortOrder === 'desc' ? (
                <>
                  <ArrowDown size={14} className="text-blue-600" />
                  <span>Récents en premier</span>
                </>
              ) : (
                <>
                  <ArrowUp size={14} className="text-emerald-600" />
                  <span>Premiers inscrits</span>
                </>
              )}
            </button>

            {/* 🎯 CORRIGÉ : BOUTON SÉLECTIONNER SANS CRASH DE RE-RENDER */}
            <button
              onClick={handleToggleSelectMode}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2.5 sm:py-3.5 rounded-xl font-black text-xs sm:text-sm border transition cursor-pointer ${
                selectMode
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <CheckSquare size={16} />
              <span className="hidden sm:inline">{selectMode ? `${selectedIds.size} sél.` : 'Sélect.'}</span>
              <span className="sm:hidden">{selectMode ? `${selectedIds.size}` : 'Sél.'}</span>
            </button>

            <div className="ml-auto flex items-center gap-2 sm:ml-0 flex-wrap">
              <div className="relative" ref={exportRef}>
                <button
                  onClick={() => setShowExportMenu(!showExportMenu)}
                  className={`flex items-center gap-1 sm:gap-2 px-3 sm:px-4 py-2.5 sm:py-3.5 rounded-xl font-black text-xs sm:text-sm border transition cursor-pointer ${
                    showExportMenu ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Download size={16} />
                  <span className="hidden sm:inline">Exporter</span>
                  <ChevronDown size={13} className={`transition-transform duration-200 ${showExportMenu ? 'rotate-180' : ''}`} />
                </button>

                {showExportMenu && (
                  <div className="absolute right-0 top-full mt-2 w-64 sm:w-72 bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-20">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                      <p className="text-xs font-black text-slate-800 tracking-tight">Exporter la liste</p>
                      <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                        {selectedIds.size > 0
                          ? `${selectedIds.size} sélectionné(s)`
                          : `${pelerinsFiltrés.length} pèlerin${pelerinsFiltrés.length > 1 ? 's' : ''}`
                        }
                      </p>
                    </div>

                    <div className="p-2 space-y-1">
                      <button
                        onClick={() => { exporterExcel(); setShowExportMenu(false) }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-50 transition text-left cursor-pointer"
                      >
                        <div className="w-9 h-9 bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-center shrink-0">
                          <FileSpreadsheet size={18} className="text-emerald-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-slate-900 text-xs sm:text-sm">Tableur Excel</p>
                          <p className="text-[10px] text-slate-400 font-medium">Format standard .xlsx</p>
                        </div>
                      </button>

                      <button
                        onClick={() => { setShowPdfModal(true); setShowExportMenu(false) }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-50 transition text-left cursor-pointer"
                      >
                        <div className="w-9 h-9 bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-center shrink-0">
                          <FileText size={18} className="text-blue-600" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-slate-900 text-xs sm:text-sm">Document PDF ({agencyBranding.nom_agence || nomAgenceLocale || 'Agence'})</p>
                          <p className="text-[10px] text-slate-400 font-medium">Canevas officiel personnalisable</p>
                        </div>
                      </button>

                      {/* 🎯 BOUTON EXPORT PASSEPORTS & PHOTOS (ZIP OU SANS ZIPPER) */}
                      <button
                        onClick={openDocsExportModal}
                        disabled={isDownloadingZip}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-blue-50/60 transition text-left cursor-pointer border-t border-slate-100 disabled:opacity-50"
                      >
                        <div className="w-9 h-9 bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center shrink-0">
                          <FolderArchive size={18} className="text-blue-700" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-black text-slate-900 text-xs sm:text-sm">Photos &amp; Passeports</p>
                          <p className="text-[10px] text-slate-500 font-medium">ZIP ou dossier direct • avec/sans photos ID</p>
                        </div>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <Link
                href="/hajj/ajouter-pelerin"
                className="flex items-center gap-1.5 sm:gap-2 bg-blue-600 text-white hover:bg-blue-700 px-3 sm:px-4 py-2.5 sm:py-3.5 rounded-xl font-black text-xs sm:text-sm shadow-sm transition"
              >
                <Plus size={16} /> <span className="hidden sm:inline">Nouveau</span>
              </Link>
            </div>
          </div>
        </div>

        {/* ── SÉLECTEUR DE DEVISE (SÉPARATION STRICTE) ── */}
        <div className="mb-4">
          <HajjCurrencyTabs
            value={deviseFilter}
            onChange={setDeviseFilter}
            includeAll
            counts={deviseCounts}
            totalCount={pelerins.length}
            size="sm"
          />
        </div>

        {/* ── CARTES STATISTIQUES EN HAUT ── */}
        {!loading && pelerinsFiltrés.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 mb-6 sm:mb-8">
            {(() => {
              const singleCurrency = deviseFilter !== 'ALL' ? deviseFilter : (activeCurrenciesInFiltered.length === 1 ? activeCurrenciesInFiltered[0].code : null)
              const encaisseMulti = activeCurrenciesInFiltered.map(c => formatHajjMoney(payeByCurrency[c.code], c.code, { compact: true }))
              const resteMulti = activeCurrenciesInFiltered.map(c => formatHajjMoney(resteByCurrency[c.code], c.code, { compact: true }))

              return [
                {
                  label: 'Total encaissé',
                  showPrivacyToggle: canViewAmounts,
                  value: !globalAmountsVisible
                    ? '••••••'
                    : singleCurrency
                      ? formatHajjMoney(payeByCurrency[singleCurrency], singleCurrency, { compact: true })
                      : (encaisseMulti[0] || '0 F'),
                  extraLines: !globalAmountsVisible || singleCurrency ? [] : encaisseMulti.slice(1),
                  sub: !globalAmountsVisible
                    ? (singleCurrency ? 'sur ••••••' : 'Montants masqués')
                    : singleCurrency
                      ? `sur ${formatHajjMoney(packageByCurrency[singleCurrency], singleCurrency, { compact: true })}`
                      : 'Séparé par devise',
                  icon: <TrendingUp size={16} className="text-slate-700" />,
                  bar: singleCurrency && packageByCurrency[singleCurrency] > 0
                    ? (payeByCurrency[singleCurrency] / packageByCurrency[singleCurrency]) * 100
                    : null,
                },
                {
                  label: 'Reste à payer',
                  showPrivacyToggle: false,
                  value: !globalAmountsVisible
                    ? '••••••'
                    : singleCurrency
                      ? formatHajjMoney(resteByCurrency[singleCurrency], singleCurrency, { compact: true })
                      : (resteMulti[0] || '0 F'),
                  extraLines: !globalAmountsVisible || singleCurrency ? [] : resteMulti.slice(1),
                  sub: `${pelerinsFiltrés.filter(p => getPaiementStatut(p) !== 'complet').length} pèlerins`,
                  icon: <AlertCircle size={16} className="text-slate-700" />,
                  bar: null,
                },
                {
                  label: 'Paiements complets',
                  showPrivacyToggle: false,
                  value: `${nbComplets}`,
                  extraLines: [],
                  sub: `${pelerinsFiltrés.length > 0 ? Math.round((nbComplets / pelerinsFiltrés.length) * 100) : 0}% du groupe`,
                  icon: <CheckCircle2 size={16} className="text-slate-700" />,
                  bar: pelerinsFiltrés.length > 0 ? (nbComplets / pelerinsFiltrés.length) * 100 : 0,
                },
                {
                  label: 'Plateforme Gouv',
                  showPrivacyToggle: false,
                  value: `${nbGouv} / ${pelerinsFiltrés.length}`,
                  extraLines: [],
                  sub: `${pelerinsFiltrés.length > 0 ? Math.round((nbGouv / pelerinsFiltrés.length) * 100) : 0}% inscrits`,
                  icon: <Clock size={16} className="text-slate-700" />,
                  bar: pelerinsFiltrés.length > 0 ? (nbGouv / pelerinsFiltrés.length) * 100 : 0,
                },
              ].map((stat, i) => (
                <div key={i} className="bg-white border border-slate-200 rounded-xl sm:rounded-2xl p-3.5 sm:p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="p-1.5 rounded-lg bg-slate-100 border border-slate-200/80 shrink-0">{stat.icon}</span>
                    <div className="text-right min-w-0">
                      <span className="block font-black text-sm sm:text-base text-slate-900 tabular-nums truncate">{stat.value}</span>
                      {stat.extraLines.map((line, idx) => (
                        <span key={idx} className="block font-black text-xs text-slate-600 tabular-nums truncate">{line}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider leading-tight">{stat.label}</p>
                    {stat.showPrivacyToggle && (
                      <button
                        type="button"
                        onClick={handleToggleGlobalAmounts}
                        aria-label={globalAmountsVisible ? 'Masquer les montants' : 'Afficher les montants'}
                        title={globalAmountsVisible ? 'Masquer les montants' : 'Afficher les montants'}
                        className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
                      >
                        {globalAmountsVisible ? <EyeOff size={12} /> : <Eye size={12} />}
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] font-bold text-slate-400 mt-0.5">{stat.sub}</p>
                  {stat.bar !== null && (
                    <div className="mt-2.5 w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.min(100, stat.bar)}%` }} />
                    </div>
                  )}
                </div>
              ))
            })()}
          </div>
        )}

        {/* ── BARRE DE RECHERCHE ── */}
        <div className="mb-4 relative group">
          <input
            ref={pcSearchInputRef}
            type="text"
            placeholder="Nom, prénom, passeport, téléphone, agence, référence… (appuyez sur /)"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 sm:pl-12 pr-28 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl border border-slate-200 bg-white text-slate-900 font-bold text-sm sm:text-base focus:border-blue-600 focus:ring-0 outline-none transition shadow-xs"
          />
          <Search className="absolute left-3.5 sm:left-4 top-3.5 text-slate-400 group-focus-within:text-blue-600 transition" size={18} />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {searchTerm && (
              <button onClick={() => setSearchTerm('')} className="p-1 text-slate-400 hover:text-slate-600 transition cursor-pointer">
                <X size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={openDesktopCommandPalette}
              title="Palette de commandes globale"
              className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[10px] font-black text-slate-500 transition cursor-pointer"
            >
              Ctrl K
            </button>
          </div>
        </div>

        {/* ── BARRE DE FILTRES RAPIDES ── */}
        <div className="mb-4 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowFilterPanel(!showFilterPanel)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-black transition border cursor-pointer ${
              showFilterPanel || hasActiveFilters
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal size={13} />
            Filtres
            {activeFilterCount > 0 && (
              <span className="bg-white/20 rounded-full w-4 h-4 flex items-center justify-center text-[9px] font-black">
                {activeFilterCount}
              </span>
            )}
          </button>

          {(['all', 'complet', 'partiel', 'non_paye'] as PaiementStatut[]).map(s => {
            const labels = { all: 'Tous', complet: '✓ Complets', partiel: '◑ Partiels', non_paye: '✗ Non payés' }
            return (
              <button
                key={s}
                onClick={() => setStatutPaiementFilter(s)}
                className={`flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-black transition border cursor-pointer ${
                  statutPaiementFilter === s
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {labels[s]}
              </button>
            )
          })}

          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-black bg-red-50 text-red-600 hover:bg-red-100 transition border border-red-200 cursor-pointer"
            >
              <X size={12} /> Réinit.
            </button>
          )}
          </div>

          {/* Sélecteur de densité du tableau PC */}
          <div className="hidden md:inline-flex items-center gap-0.5 bg-white border border-slate-200 p-0.5 rounded-xl shadow-2xs">
            <button
              type="button"
              onClick={() => handleToggleDensity('comfort')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                tableDensity === 'comfort' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Confort
            </button>
            <button
              type="button"
              onClick={() => handleToggleDensity('compact')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                tableDensity === 'compact' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Compact
            </button>
          </div>
        </div>

        {/* ── PANNEAU DE FILTRES AVANCÉS ── */}
        {showFilterPanel && (
          <div className="mb-6 bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-2 flex items-center gap-1.5">
                Filtrer par Hôtel assigné
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setHotelFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                    hotelFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Tous les hôtels
                </button>
                {uniqueHotels.map(h => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHotelFilter(h)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                      hotelFilter === h
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-2">Plateforme d'inscription</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { key: 'all', label: 'Toutes' },
                  { key: 'gouv', label: 'Gouv' },
                  { key: 'nusuk', label: 'Nusuk' },
                  { key: 'both', label: 'Les deux' },
                  { key: 'neither', label: 'Aucune' },
                ].map(opt => (
                  <button
                    key={opt.key}
                    onClick={() => setPlateformeFilter(opt.key as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition border cursor-pointer ${
                      plateformeFilter === opt.key
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-2">Filtrer par champ</p>
              <div className="flex flex-wrap gap-2">
                {([
                  { type: 'date', icon: <Calendar size={12} />, label: 'Date inscription' },
                  { type: 'date_depart', icon: <Calendar size={12} />, label: 'Date départ' },
                  { type: 'date_retour', icon: <Calendar size={12} />, label: 'Date retour' },
                  { type: 'reference', icon: <Hash size={12} />, label: 'Référence' },
                  { type: 'agence', icon: <Building2 size={12} />, label: 'Agence' },
                  { type: 'phone', icon: <Phone size={12} />, label: 'Téléphone' },
                ] as { type: FilterType; icon: React.ReactNode; label: string }[]).map(f => (
                  <button
                    key={f.type as string}
                    onClick={() => handleFilterTypeClick(f.type)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition border cursor-pointer ${
                      activeFilterType === f.type
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {f.icon} {f.label}
                  </button>
                ))}
              </div>
            </div>

            {activeFilterType && (
              <div className="bg-slate-50 rounded-xl p-3 sm:p-4 border border-slate-200 max-h-44 overflow-y-auto">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Choisir une valeur :</span>
                  {selectedFilterValue && (
                    <span className="bg-blue-50 text-blue-700 text-[10px] font-black px-2 py-0.5 rounded-md flex items-center gap-1 border border-blue-200">
                      {selectedFilterValue}
                      <X size={10} className="cursor-pointer" onClick={() => setSelectedFilterValue(null)} />
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {getFilterOptions().length === 0 ? (
                    <span className="text-xs font-bold text-slate-400 italic">Aucune donnée disponible</span>
                  ) : (
                    getFilterOptions().map((option, index) => (
                      <button
                        key={index}
                        onClick={() => setSelectedFilterValue(option)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border ${
                          selectedFilterValue === option
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {option}
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── BARRE DE SÉLECTION MULTIPLE ── */}
        {selectMode && (
          <div className="mb-4 bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <button onClick={toggleSelectAll} className="flex items-center gap-2 text-slate-800 font-black text-xs sm:text-sm hover:text-black transition cursor-pointer">
              {selectedIds.size === pelerinsFiltrés.length && pelerinsFiltrés.length > 0
                ? <CheckSquare size={18} /> : <Square size={18} />}
              {selectedIds.size > 0 ? `${selectedIds.size} sélectionné(s)` : 'Tout sélectionner'}
            </button>
            {selectedIds.size > 0 && (
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={() => setShowPdfModal(true)}
                  className="flex items-center gap-1.5 bg-blue-600 text-white px-3 py-2 rounded-xl text-xs font-black hover:bg-blue-700 transition shadow-xs cursor-pointer"
                >
                  <FileText size={14} /> Export
                </button>
                <button
                  onClick={openDocsExportModal}
                  disabled={isDownloadingZip}
                  className="flex items-center gap-1.5 bg-slate-900 text-white px-3 py-2 rounded-xl text-xs font-black hover:bg-slate-800 transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  <FolderArchive size={14} /> Docs ({selectedIds.size})
                </button>
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="flex items-center gap-1.5 bg-red-600 text-white px-3 py-2 rounded-xl text-xs font-black hover:bg-red-700 transition shadow-xs cursor-pointer"
                >
                  <Trash2 size={14} /> Supprimer
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── LISTE DE DONNÉES ── */}
        <div className="space-y-3 sm:space-y-4 md:space-y-0">
          {loading ? (
            <div className="py-16 sm:py-20 flex flex-col items-center justify-center text-slate-400 font-black uppercase tracking-widest gap-3">
              <Loader2 className="animate-spin text-blue-600" size={28} />
              Chargement des pèlerins (local)...
            </div>
          ) : pelerinsFiltrés.length === 0 ? (
            <div className="py-16 sm:py-20 flex flex-col items-center justify-center gap-4 text-center">
              <div className="w-14 sm:w-16 h-14 sm:h-16 bg-white border border-slate-200 rounded-2xl flex items-center justify-center">
                <Search size={24} className="text-slate-400" />
              </div>
              <div>
                <p className="font-black text-slate-800 text-base sm:text-lg">Aucun résultat</p>
                <p className="text-slate-400 font-medium text-xs sm:text-sm mt-1">Essayez de modifier vos filtres ou votre recherche</p>
              </div>
              <button onClick={clearAllFilters} className="text-blue-600 font-black text-xs sm:text-sm hover:underline cursor-pointer">Réinitialiser tout</button>
            </div>
          ) : (
            <>
              {/* ── CARTES MOBILE AVEC NUMÉROTATION FIXE CONSERVÉE ── */}
              <div className="md:hidden space-y-3">
                {pelerinsFiltrés.map((p) => {
                  const statut = getPaiementStatut(p)
                  const badgeColor = getPaiementBadgeColor(statut)
                  const isSelected = selectedIds.has(p.id)
                  const photoUrl = p.photo_url ? getPassportPublicUrl(p.photo_url) : null
                  const fixedNumber = pelerinNumberMap.get(p.id) || '-'

                  return (
                    <div
                      key={p.id}
                      className={`bg-white rounded-2xl border transition-colors overflow-hidden ${
                        isSelected ? 'border-blue-600' : 'border-slate-200'
                      }`}
                    >
                      <div className="px-4 pt-4 pb-3">
                        <div className="flex items-start gap-3">
                          {selectMode && (
                            <button onClick={() => toggleSelect(p.id)} className="mt-0.5 shrink-0">
                              {isSelected ? <CheckSquare size={20} className="text-blue-600" /> : <Square size={20} className="text-slate-300" />}
                            </button>
                          )}

                          {/* 🎯 Numéro pérenne fixe officiel */}
                          <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 font-mono font-black text-[10px] flex items-center justify-center shrink-0">
                            #{fixedNumber}
                          </div>

                          {/* Photo d'identité sans bordure noire */}
                          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/60 text-slate-800 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-2xs">
                            {photoUrl ? (
                              <img src={photoUrl} alt={p.nom_complet} className="w-full h-full object-cover" />
                            ) : (
                              <span>{getInitiales(p)}</span>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <h3 className="font-black text-slate-900 text-sm leading-tight truncate">
                              {p.prenom} {p.nom_complet}
                            </h3>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="font-mono text-[9px] bg-slate-100 px-2 py-0.5 rounded-md text-slate-700 font-bold border border-slate-200/80">
                                {p.num_passeport || 'Sans passeport'}
                              </span>
                              {p.telephone_pelerin && (
                                <span className="text-[10px] text-slate-400 font-medium">{p.telephone_pelerin}</span>
                              )}
                            </div>
                          </div>

                          <span className={`text-[9px] font-black px-2 py-1 rounded-md border shrink-0 ${badgeColor}`}>
                            {statut === 'complet' ? '✓ COMPLET' : statut === 'partiel' ? '◑ PARTIEL' : '✗ NON PAYÉ'}
                          </span>
                        </div>
                      </div>

                      <div className="px-4 pb-3">
                        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80">
                          <div className="flex justify-between items-center text-[10px] font-black uppercase mb-1.5">
                            <span className="text-slate-500 flex items-center gap-1.5">
                              Paiement
                              <span className={`px-1.5 py-0.5 rounded border text-[9px] font-black ${HAJJ_CURRENCY_MAP[p.devise].badgeClass}`}>
                                {p.devise}
                              </span>
                            </span>
                            <span className="font-black text-blue-600">{Math.round((p.total_paye / (p.prix_package || 1)) * 100) || 0}%</span>
                          </div>
                          <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden mb-1.5">
                            <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.min((p.total_paye / (p.prix_package || 1)) * 100, 100)}%` }} />
                          </div>
                          <div className="flex justify-between text-[10px] font-bold text-slate-600 tabular-nums">
                            <span>{formatHajjMoney(p.total_paye, p.devise, { compact: true })}</span>
                            <span className="text-slate-400">{formatHajjMoney(p.prix_package, p.devise, { compact: true })}</span>
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-slate-100 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex gap-1.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[9px] font-black border ${p.sur_plateforme_gouv ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${p.sur_plateforme_gouv ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                            GOUV
                          </span>
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[9px] font-black border ${p.sur_plateforme_nusuk ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${p.sur_plateforme_nusuk ? 'bg-blue-500' : 'bg-slate-300'}`} />
                            NUSUK
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQuickViewPelerin(p)}
                            className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1 border border-slate-200 cursor-pointer"
                            title="Aperçu rapide"
                          >
                            <Eye size={14} />
                            <span>Aperçu</span>
                          </button>

                          <Link
                            onClick={handlePersistScroll}
                            href={`/hajj/pelerin?id=${p.id}`}
                            className="bg-slate-900 text-white hover:bg-blue-600 px-3.5 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-colors"
                          >
                            Dossier <ChevronRight size={13} />
                          </Link>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* ── TABLEAU DESKTOP PLEINE PAGE : SCROLL NATUREL, TRIABLE, COPIE 1-CLIC & SÉLECTION DIRECTE ── */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50/90 border-b border-slate-200">
                    <tr>
                        <th className="pl-5 pr-1 py-3.5 w-10">
                          <button
                            type="button"
                            onClick={toggleSelectAll}
                            title="Tout sélectionner"
                            className="cursor-pointer flex items-center justify-center"
                          >
                            {selectedIds.size === pelerinsTries.length && pelerinsTries.length > 0
                              ? <CheckSquare size={16} className="text-blue-600" />
                              : <Square size={16} className="text-slate-300 hover:text-slate-500" />}
                          </button>
                        </th>
                        <th className="px-2 py-3.5 w-14 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleColumnSort('num')}
                            className="inline-flex items-center gap-1 text-[10px] font-black text-slate-500 hover:text-slate-900 uppercase tracking-widest cursor-pointer"
                          >
                            <span>#</span>
                            {sortColumn === 'num' ? (
                              sortOrder === 'desc' ? <ArrowDown size={11} className="text-blue-600" /> : <ArrowUp size={11} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={11} className="opacity-35" />
                            )}
                          </button>
                        </th>
                        <th className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleToggleColumnSort('nom')}
                            className="inline-flex items-center gap-1.5 text-[10px] font-black text-slate-500 hover:text-slate-900 uppercase tracking-widest cursor-pointer"
                          >
                            <span>Pèlerin</span>
                            {sortColumn === 'nom' ? (
                              sortOrder === 'asc' ? <ArrowUp size={11} className="text-blue-600" /> : <ArrowDown size={11} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={11} className="opacity-35" />
                            )}
                          </button>
                        </th>
                        <th className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleToggleColumnSort('passeport')}
                            className="inline-flex items-center gap-1.5 text-[10px] font-black text-slate-500 hover:text-slate-900 uppercase tracking-widest cursor-pointer"
                          >
                            <span>Passeport</span>
                            {sortColumn === 'passeport' ? (
                              sortOrder === 'asc' ? <ArrowUp size={11} className="text-blue-600" /> : <ArrowDown size={11} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={11} className="opacity-35" />
                            )}
                          </button>
                        </th>
                        <th className="px-5 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleToggleColumnSort('nusuk')}
                            className="inline-flex items-center gap-1.5 text-[10px] font-black text-slate-500 hover:text-slate-900 uppercase tracking-widest cursor-pointer"
                          >
                            <span>Nusuk</span>
                            {sortColumn === 'nusuk' ? (
                              sortOrder === 'desc' ? <ArrowDown size={11} className="text-blue-600" /> : <ArrowUp size={11} className="text-blue-600" />
                            ) : (
                              <ArrowUpDown size={11} className="opacity-35" />
                            )}
                          </button>
                        </th>
                        <th className="px-5 py-3.5">
                          {role === 'admin' ? (
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Agence</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleColumnSort('paiement')}
                              className="inline-flex items-center gap-1.5 text-[10px] font-black text-slate-500 hover:text-slate-900 uppercase tracking-widest cursor-pointer"
                            >
                              <span>Paiement</span>
                              {sortColumn === 'paiement' ? (
                                sortOrder === 'desc' ? <ArrowDown size={11} className="text-blue-600" /> : <ArrowUp size={11} className="text-blue-600" />
                              ) : (
                                <ArrowUpDown size={11} className="opacity-35" />
                              )}
                            </button>
                          )}
                        </th>
                        <th className="px-5 py-3.5 text-[10px] font-black text-slate-500 uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pelerinsTries.map((p) => {
                        const isSelected = selectedIds.has(p.id)
                        const isQuickViewing = quickViewPelerin?.id === p.id
                        const photoUrl = p.photo_url ? getPassportPublicUrl(p.photo_url) : null
                        const scanUrl = p.document_url ? getPassportPublicUrl(p.document_url) : null
                        const fixedNumber = pelerinNumberMap.get(p.id) || '-'
                        const isCompact = tableDensity === 'compact'
                        const rowPy = isCompact ? 'py-2' : 'py-3.5'
                        const pctPaye = Math.round((p.total_paye / (p.prix_package || 1)) * 100) || 0

                        return (
                          <tr
                            key={p.id}
                            onMouseEnter={() => router.prefetch(`/hajj/pelerin?id=${p.id}`)}
                            className={`group transition-colors duration-100 ${
                              isQuickViewing
                                ? 'bg-blue-50/70'
                                : isSelected
                                ? 'bg-blue-50/40'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className={`pl-5 pr-1 ${rowPy}`}>
                              <button
                                type="button"
                                onClick={() => toggleSelect(p.id)}
                                className="cursor-pointer flex items-center justify-center"
                              >
                                {isSelected
                                  ? <CheckSquare size={16} className="text-blue-600" />
                                  : <Square size={16} className="text-slate-300 group-hover:text-slate-500 transition-colors" />}
                              </button>
                            </td>

                            {/* 🎯 Le numéro reste fixé à son ordre d'inscription réel (#17 reste #17) */}
                            <td className={`px-2 ${rowPy} text-center font-mono font-bold text-xs text-slate-500 tabular-nums`}>
                              #{fixedNumber}
                            </td>

                            <td className={`px-5 ${rowPy}`}>
                              <div className="flex items-center gap-3 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => setQuickViewPelerin(p)}
                                  className={`${isCompact ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-xl'} bg-slate-100 border border-slate-200/70 text-slate-700 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden shadow-2xs cursor-pointer`}
                                >
                                  {photoUrl ? (
                                    <img src={photoUrl} alt={p.nom_complet} className="w-full h-full object-cover object-top" />
                                  ) : (
                                    <span>{getInitiales(p)}</span>
                                  )}
                                </button>
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => setQuickViewPelerin(p)}
                                    className="font-black text-slate-900 hover:text-blue-600 text-sm text-left truncate block transition-colors cursor-pointer"
                                  >
                                    {p.prenom} {p.nom_complet}
                                  </button>
                                  {p.telephone_pelerin ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyText(p.telephone_pelerin, `tel-${p.id}`, 'Téléphone')}
                                      title="Cliquer pour copier le numéro"
                                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700 font-medium tabular-nums cursor-pointer transition-colors"
                                    >
                                      <span>{p.telephone_pelerin}</span>
                                      {copiedCellKey === `tel-${p.id}` ? (
                                        <Check size={11} className="text-emerald-600" />
                                      ) : (
                                        <Copy size={10} className="opacity-0 group-hover:opacity-60 transition-opacity" />
                                      )}
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-300 font-medium">Aucun numéro</span>
                                  )}
                                </div>
                              </div>
                            </td>

                            <td className={`px-5 ${rowPy}`}>
                              {p.num_passeport ? (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyText(p.num_passeport, `pp-${p.id}`, 'Passeport')}
                                  title="Cliquer pour copier le passeport"
                                  className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 px-2.5 py-1 rounded-lg font-mono font-bold text-slate-700 uppercase text-xs border border-slate-200 transition cursor-pointer"
                                >
                                  <span>{p.num_passeport}</span>
                                  {copiedCellKey === `pp-${p.id}` ? (
                                    <Check size={11} className="text-emerald-600" />
                                  ) : (
                                    <Copy size={11} className="text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                                  )}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-300 font-mono">—</span>
                              )}
                            </td>

                            <td className={`px-5 ${rowPy}`}>
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                  p.sur_plateforme_nusuk
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200/70'
                                    : 'bg-slate-50 text-slate-400 border border-slate-200/70'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${p.sur_plateforme_nusuk ? 'bg-blue-600' : 'bg-slate-300'}`} />
                                {p.sur_plateforme_nusuk ? 'Inscrit' : 'En attente'}
                              </span>
                            </td>

                            <td className={`px-5 ${rowPy}`}>
                              {role === 'admin' ? (
                                <span className="font-bold text-slate-900 text-sm">{p.agences?.nom_agence}</span>
                              ) : (
                                <div className="w-40">
                                  <div className="flex justify-between items-center text-[10px] font-black uppercase mb-1">
                                    <span className={pctPaye >= 100 ? 'text-emerald-600' : 'text-blue-600'}>{pctPaye}%</span>
                                    <span className={`px-1.5 py-0.5 rounded border text-[9px] font-black ${HAJJ_CURRENCY_MAP[p.devise].badgeClass}`}>
                                      {p.devise}
                                    </span>
                                  </div>
                                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden mb-1">
                                    <div
                                      className={`h-full rounded-full ${pctPaye >= 100 ? 'bg-emerald-500' : 'bg-blue-600'}`}
                                      style={{ width: `${Math.min(pctPaye, 100)}%` }}
                                    />
                                  </div>
                                  <div className="flex justify-between text-xs font-bold text-slate-700 tabular-nums">
                                    <span>{formatHajjMoney(p.total_paye, p.devise, { compact: true })}</span>
                                    <span className="text-slate-400">/ {formatHajjMoney(p.prix_package, p.devise, { compact: true })}</span>
                                  </div>
                                </div>
                              )}
                            </td>

                            <td className={`px-5 ${rowPy} text-right`}>
                              <div className="flex items-center justify-end gap-1.5">
                                {scanUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewLightbox({
                                        src: scanUrl,
                                        title: `Passeport — ${p.prenom} ${p.nom_complet}`,
                                        fileName: `${`${p.prenom || ''} ${p.nom_complet || ''}`.trim() || 'Pelerin'} - Passeport.jpg`,
                                      })
                                    }
                                    title="Aperçu rapide du passeport"
                                    className="p-2 bg-blue-50/70 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-xl transition cursor-pointer"
                                  >
                                    <FileCheck size={14} />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => setQuickViewPelerin(p)}
                                  title="Tiroir Aperçu rapide"
                                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl transition cursor-pointer"
                                >
                                  <Eye size={14} />
                                </button>

                                <Link
                                  onClick={handlePersistScroll}
                                  href={`/hajj/pelerin?id=${p.id}`}
                                  className="inline-flex items-center gap-1 px-3.5 py-2 bg-slate-900 text-white rounded-xl font-black text-xs hover:bg-blue-600 transition-colors shadow-2xs"
                                >
                                  Détails <ChevronRight size={13} />
                                </Link>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
              </div>

              {/* Barre flottante d'actions groupées PC dès que ≥ 1 pèlerin est coché */}
              {selectedIds.size > 0 && (
                <div className="hidden md:flex fixed bottom-6 left-1/2 -translate-x-1/2 lg:left-[calc(50%+128px)] z-[45] items-center gap-2 bg-slate-900 text-white px-3.5 py-2.5 rounded-2xl shadow-2xl border border-white/10 animate-in slide-in-from-bottom duration-150">
                  <span className="px-2.5 py-1 rounded-xl bg-blue-600 text-xs font-black tabular-nums">
                    {selectedIds.size} sélectionné{selectedIds.size > 1 ? 's' : ''}
                  </span>
                  <div className="w-px h-5 bg-white/15 mx-0.5" />
                  <button
                    type="button"
                    onClick={() => setShowPdfModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition cursor-pointer"
                  >
                    <FileText size={13} /> Liste PDF
                  </button>
                  <button
                    type="button"
                    disabled={isDownloadingZip}
                    onClick={openDocsExportModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    <FolderArchive size={13} /> Passeports/Photos
                  </button>
                  <button
                    type="button"
                    onClick={exporterExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition cursor-pointer"
                  >
                    <FileSpreadsheet size={13} /> Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-xs font-bold transition cursor-pointer"
                  >
                    <Trash2 size={13} /> Supprimer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedIds(new Set())
                      setSelectMode(false)
                    }}
                    title="Effacer la sélection"
                    className="p-1.5 rounded-xl hover:bg-white/15 text-slate-300 transition cursor-pointer ml-0.5"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── COMPTEUR BAS DE PAGE ── */}
        {!loading && pelerinsFiltrés.length > 0 && (
          <div className="mt-6 sm:mt-8 text-center">
            <p className="text-xs font-bold text-slate-400">
              {pelerinsFiltrés.length} pèlerin{pelerinsFiltrés.length > 1 ? 's' : ''} affiché{pelerinsFiltrés.length > 1 ? 's' : ''}
              {hasActiveFilters && ` sur ${pelerins.length} au total`}
            </p>
          </div>
        )}
        </div>

        {/* =================================================================== */}
        {/* 📱 BOTTOM SHEETS NATIFS MOBILE (EXPORT & FILTRES AVANCÉS)           */}
        {/* =================================================================== */}

        {/* 1. Bottom Sheet Exporter (Swipe 60 FPS GPU) */}
        {mobileExportSheetOpen && (
          <div className="fixed inset-0 z-[9999] flex items-end md:hidden">
            <div
              ref={exportSwipe.backdropRef}
              onClick={exportSwipe.closeWithAnimation}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
            />
            <div
              ref={exportSwipe.sheetRef}
              {...exportSwipe.swipeHandlers}
              onClick={(e) => e.stopPropagation()}
              style={{ willChange: 'transform' }}
              className="relative z-10 w-full bg-white rounded-t-[2rem] shadow-2xl px-5 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5 animate-in slide-in-from-bottom duration-200"
            >
              <NativeSheetGrabber grabberRef={exportSwipe.grabberRef} />
              <div data-sheet-handle="true" className="space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Exporter les dossiers</h3>
                    <p className="text-xs font-semibold text-slate-500">
                      {selectedIds.size > 0
                        ? `${selectedIds.size} sélectionné(s)`
                        : `${pelerinsFiltrés.length} pèlerin${pelerinsFiltrés.length > 1 ? 's' : ''}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={exportSwipe.closeWithAnimation}
                    aria-label="Fermer"
                    className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center active:scale-90 transition cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileExportSheetOpen(false)
                    exporterExcel()
                  }}
                  className="w-full min-h-[64px] p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3.5 text-left active:scale-[0.98] transition cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200/80 flex items-center justify-center shrink-0">
                    <FileSpreadsheet size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-slate-900">Tableur Excel</p>
                    <p className="text-xs font-medium text-slate-500">Format standard .xlsx</p>
                  </div>
                  <ChevronRight size={18} className="text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileExportSheetOpen(false)
                    setShowPdfModal(true)
                  }}
                  className="w-full min-h-[64px] p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3.5 text-left active:scale-[0.98] transition cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200/80 flex items-center justify-center shrink-0">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-slate-900">Document PDF</p>
                    <p className="text-xs font-medium text-slate-500 truncate">
                      Répertoire officiel ({nomAgenceLocale || 'Agence'})
                    </p>
                  </div>
                  <ChevronRight size={18} className="text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  disabled={isDownloadingZip}
                  onClick={openDocsExportModal}
                  className="w-full min-h-[64px] p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center gap-3.5 text-left active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <FolderArchive size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-slate-900">Photos &amp; Passeports</p>
                    <p className="text-xs font-medium text-slate-500 truncate">
                      ZIP ou direct • dossiers personnalisables
                    </p>
                  </div>
                  <ChevronRight size={18} className="text-slate-400 shrink-0" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setMobileExportSheetOpen(false)}
                className="w-full h-12 rounded-2xl bg-slate-100 text-slate-700 font-black text-sm active:scale-[0.98] transition cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}

        {/* 2. Bottom Sheet Filtres avancés & Tri (Swipe 60 FPS GPU) */}
        {mobileFilterSheetOpen && (
          <div className="fixed inset-0 z-[9999] flex items-end md:hidden">
            <div
              ref={filterSwipe.backdropRef}
              onClick={filterSwipe.closeWithAnimation}
              className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
            />
            <div
              ref={filterSwipe.sheetRef}
              {...filterSwipe.swipeHandlers}
              onClick={(e) => e.stopPropagation()}
              style={{ willChange: 'transform' }}
              className="relative z-10 w-full bg-white rounded-t-[2rem] shadow-2xl max-h-[88dvh] flex flex-col animate-in slide-in-from-bottom duration-200"
            >
              <NativeSheetGrabber grabberRef={filterSwipe.grabberRef} />
              <div
                data-sheet-handle="true"
                className="px-5 pt-1 pb-3.5 border-b border-slate-100 shrink-0"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900">Filtres & Tri</h3>
                    <p className="text-xs font-semibold text-slate-500">
                      {pelerinsFiltrés.length} pèlerin{pelerinsFiltrés.length > 1 ? 's' : ''} affiché
                      {pelerinsFiltrés.length > 1 ? 's' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={filterSwipe.closeWithAnimation}
                    aria-label="Fermer"
                    className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center active:scale-90 transition cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-5 overflow-y-auto">
                {/* Ordre d'affichage */}
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                    Ordre d'affichage
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSortOrder('desc')}
                      className={`h-11 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        sortOrder === 'desc'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <ArrowDown size={14} /> Récents d'abord
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortOrder('asc')}
                      className={`h-11 rounded-2xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        sortOrder === 'asc'
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <ArrowUp size={14} /> Premiers inscrits
                    </button>
                  </div>
                </div>

                {/* Plateforme */}
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                    Plateforme d'inscription
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { key: 'all', label: 'Toutes' },
                      { key: 'gouv', label: 'Gouv' },
                      { key: 'nusuk', label: 'Nusuk' },
                      { key: 'both', label: 'Les deux' },
                      { key: 'neither', label: 'Aucune' },
                    ].map(opt => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setPlateformeFilter(opt.key as any)}
                        className={`h-10 px-4 rounded-xl text-xs font-bold transition cursor-pointer ${
                          plateformeFilter === opt.key
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Hôtel assigné */}
                {uniqueHotels.length > 0 && (
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                      Hôtel assigné
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setHotelFilter('all')}
                        className={`h-10 px-4 rounded-xl text-xs font-bold transition cursor-pointer ${
                          hotelFilter === 'all'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Tous les hôtels
                      </button>
                      {uniqueHotels.map(h => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setHotelFilter(h)}
                          className={`h-10 px-4 rounded-xl text-xs font-bold transition cursor-pointer ${
                            hotelFilter === h
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {h}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Filtrer par champ */}
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                    Filtrer par champ
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {([
                      { type: 'date', icon: <Calendar size={13} />, label: 'Inscription' },
                      { type: 'date_depart', icon: <Calendar size={13} />, label: 'Départ' },
                      { type: 'date_retour', icon: <Calendar size={13} />, label: 'Retour' },
                      { type: 'reference', icon: <Hash size={13} />, label: 'Référence' },
                      { type: 'agence', icon: <Building2 size={13} />, label: 'Agence' },
                      { type: 'phone', icon: <Phone size={13} />, label: 'Téléphone' },
                    ] as { type: FilterType; icon: React.ReactNode; label: string }[]).map(f => (
                      <button
                        key={f.type as string}
                        type="button"
                        onClick={() => handleFilterTypeClick(f.type)}
                        className={`h-10 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          activeFilterType === f.type
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {f.icon} {f.label}
                      </button>
                    ))}
                  </div>

                  {activeFilterType && (
                    <div className="mt-3 p-3.5 bg-slate-50 rounded-2xl border border-slate-200 max-h-44 overflow-y-auto space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                          Choisir une valeur
                        </span>
                        {selectedFilterValue && (
                          <button
                            type="button"
                            onClick={() => setSelectedFilterValue(null)}
                            className="text-[11px] font-bold text-blue-600 flex items-center gap-1 cursor-pointer"
                          >
                            {selectedFilterValue} <X size={12} />
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {getFilterOptions().length === 0 ? (
                          <span className="text-xs font-semibold text-slate-400 italic">
                            Aucune donnée disponible
                          </span>
                        ) : (
                          getFilterOptions().map((option, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedFilterValue(option)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                                selectedFilterValue === option
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white text-slate-700 border border-slate-200'
                              }`}
                            >
                              {option}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-slate-100 bg-white space-y-2 shrink-0">
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-12 px-4 rounded-2xl bg-slate-100 text-slate-700 font-black text-xs active:scale-95 transition cursor-pointer"
                  >
                    Réinitialiser
                  </button>
                  <button
                    type="button"
                    onClick={filterSwipe.closeWithAnimation}
                    className="h-12 flex-1 rounded-2xl bg-slate-900 text-white font-black text-sm shadow-sm active:scale-[0.98] transition cursor-pointer"
                  >
                    Afficher ({pelerinsFiltrés.length})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={filterSwipe.closeWithAnimation}
                  className="w-full h-11 rounded-2xl bg-slate-100 border border-slate-200/70 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
                >
                  <X size={15} />
                  <span>Fermer</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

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