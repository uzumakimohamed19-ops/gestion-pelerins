/* eslint-disable @next/next/no-img-element */
'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { usePowerSync, useQuery } from '@powersync/react'
import { requireSupabaseRows, supabase, getUser } from '@/lib/supabase'
import { 
  User, CreditCard, ArrowLeft, Pencil, Printer, Receipt, Save, Syringe, 
  BookOpen, Hotel, Plane, Loader2, ShieldCheck, Tag, Building, 
  AlertTriangle, MessageCircle, Clock, TrendingUp, UserPlus, FileCheck, PlaneTakeoff,
  UserCheck, UserRound, Globe, CheckCircle2, Eye, FileText, Camera, Download, Share2, QrCode, Image as ImageIcon, X,
  Copy, Check, ChevronLeft, ChevronRight, RotateCcw, Link2
} from 'lucide-react'
import Link from 'next/link'

import { useUI } from '@/lib/UIContext'
import { useWorkProfile } from '@/lib/ProfileContext'
import { notifyDirectorActivity } from '@/lib/directorAlerts'
import { getPassportPublicUrl, uploadPassportFile } from '@/lib/hajjPassport'
import { nativeToast } from '@/lib/nativeFeedback'
import { hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { recordRecentPilgrim } from '@/lib/recentPilgrims'
import { useScrolledTopBar } from '@/lib/useScrolledTopBar'
import { saveBlobToDevice, shareBlobNatively } from '@/lib/nativeShare'
import dynamic from 'next/dynamic'
import { exportReceiptPng } from '@/lib/receiptImageGenerator'
import { exportPelerinBadgeCard } from '@/lib/pelerinBadgeCard'
import VoiceMicButton from '@/components/VoiceMicButton'
import FamilyMahramCard from '@/components/hajj/FamilyMahramCard'
import PilgrimTrackingShareModal from '@/components/hajj/PilgrimTrackingShareModal'
import ClientPrivacyToggleButton from '@/components/hajj/ClientPrivacyToggleButton'
import { useHajjAmountPrivacy } from '@/lib/hajjAmountPrivacy'
import { mergeFamilyMetaIntoNotes, parseFamilyMeta, stripFamilyMeta } from '@/lib/hajjFamily'
import { buildSignedReceiptMeta } from '@/lib/hajjReceiptAuth'

const NativeImageLightbox = dynamic(
  () => import('@/components/NativeImageLightbox'),
  { ssr: false }
)
const WhatsAppTemplatesSheet = dynamic(
  () => import('@/components/hajj/WhatsAppTemplatesSheet'),
  { ssr: false }
)
import { formatAuthorInline, formatProfileRoleLabel, getProfileRoleBadgeClass } from '@/lib/profileAuthor'
import {
  HAJJ_CURRENCIES,
  HAJJ_CURRENCY_MAP,
  formatHajjMoney,
  formatHajjMoneyPdf,
  getHajjCurrencySymbol,
  normalizeHajjCurrency,
  type HajjCurrency,
} from '@/lib/hajjCurrency'

// ─── AVATARS PÈLERINS AFRICAINS DYNAMIQUES (SVG) ─────────────────────────────

const AvatarHommeJeune = ({ size = 56 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="36" cy="36" r="36" fill="#1a1a2e"/>
    <path d="M16,72 Q14,54 18,44 Q26,36 36,38 Q46,36 54,44 Q58,54 56,72Z" fill="#f8f8f8"/>
    <path d="M54,44 Q62,46 60,72 L56,72 Q58,54 54,44Z" fill="#ededed"/>
    <rect x="31" y="38" width="10" height="8" rx="3" fill="#7a4e2d"/>
    <ellipse cx="36" cy="28" rx="13" ry="14" fill="#8B5E3C"/>
    <path d="M23,22 Q24,14 36,12 Q48,14 49,22 Q46,16 36,15 Q26,16 23,22Z" fill="#1a0a00"/>
    <ellipse cx="30" cy="26" rx="2" ry="2.5" fill="#3d1a00"/>
    <ellipse cx="42" cy="26" rx="2" ry="2.5" fill="#3d1a00"/>
    <path d="M30,34 Q36,37 42,34" stroke="#5a3020" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
    <path d="M27,22 Q30,20 33,22" stroke="#1a0a00" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <path d="M39,22 Q42,20 45,22" stroke="#1a0a00" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
  </svg>
);

const AvatarHommeVieux = ({ size = 56 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="36" cy="36" r="36" fill="#1a1a2e"/>
    <path d="M16,72 Q14,54 18,44 Q26,36 36,38 Q46,36 54,44 Q58,54 56,72Z" fill="#f8f8f8"/>
    <path d="M54,44 Q62,46 60,72 L56,72 Q58,54 54,44Z" fill="#ededed"/>
    <path d="M24,34 Q22,44 26,48 Q36,52 46,48 Q50,44 48,34 Q42,40 36,40 Q30,40 24,34Z" fill="#d8d0c4"/>
    <rect x="31" y="38" width="10" height="6" rx="3" fill="#6a3e25"/>
    <ellipse cx="36" cy="27" rx="13" ry="14" fill="#7a4e2d"/>
    <path d="M23,21 Q24,13 36,11 Q48,13 49,21 Q46,15 36,14 Q26,15 23,21Z" fill="#b8b0a4"/>
    <path d="M23,21 Q21,26 22,30 Q24,25 23,21Z" fill="#c8c0b4"/>
    <path d="M49,21 Q51,26 50,30 Q48,25 49,21Z" fill="#c8c0b4"/>
    <ellipse cx="30" cy="25" rx="2" ry="2.5" fill="#3d1a00"/>
    <ellipse cx="42" cy="25" rx="2" ry="2.5" fill="#3d1a00"/>
    <path d="M27,21 Q30,19 33,21" stroke="#a09080" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <path d="M39,21 Q42,19 45,21" stroke="#a09080" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <path d="M26,25 Q28,24 30,25" stroke="#5a3020" strokeWidth="0.8" fill="none" strokeLinecap="round"/>
    <path d="M42,25 Q44,24 46,25" stroke="#5a3020" strokeWidth="0.8" fill="none" strokeLinecap="round"/>
    <path d="M28,31 Q32,33 36,33 Q40,33 44,31" stroke="#5a3020" strokeWidth="0.8" fill="none" strokeLinecap="round"/>
    <path d="M24,20 Q22,15 24,12" stroke="#6a4030" strokeWidth="0.8" fill="none" strokeLinecap="round"/>
    <path d="M48,20 Q50,15 48,12" stroke="#6a4030" strokeWidth="0.8" fill="none" strokeLinecap="round"/>
  </svg>
);

const AvatarFemmeJeune = ({ size = 56 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="36" cy="36" r="36" fill="#1a1a2e"/>
    <path d="M14,72 Q12,52 16,42 Q24,34 36,36 Q48,34 56,42 Q60,52 58,72Z" fill="#f0f0f0"/>
    <path d="M16,42 Q10,48 12,72 L16,72 Q14,54 16,42Z" fill="#f5f5f5"/>
    <path d="M56,42 Q62,48 60,72 L56,72 Q58,54 56,42Z" fill="#f5f5f5"/>
    <path d="M19,22 Q36,10 53,22 Q58,30 56,42 Q46,34 36,34 Q26,34 16,42 Q14,30 19,22Z" fill="#f0f0f0"/>
    <rect x="31" y="34" width="10" height="6" rx="3" fill="#7a4e2d"/>
    <ellipse cx="36" cy="26" rx="12" ry="13" fill="#8B5E3C"/>
    <ellipse cx="30" cy="24" rx="2" ry="2.5" fill="#3d1a00"/>
    <ellipse cx="42" cy="24" rx="2" ry="2.5" fill="#3d1a00"/>
    <path d="M27,20 Q30,18 33,20" stroke="#3d1a00" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <path d="M39,20 Q42,18 45,20" stroke="#3d1a00" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <path d="M30,32 Q36,36 42,32" stroke="#5a3020" strokeWidth="1.2" fill="none" strokeLinecap="round"/>
  </svg>
);

const AvatarFemmeVieille = ({ size = 56 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="36" cy="36" r="36" fill="#1a1a2e"/>
    <path d="M14,72 Q12,52 16,42 Q24,34 36,36 Q48,34 56,42 Q60,52 58,72Z" fill="#e8e4de"/>
    <path d="M16,42 Q10,48 12,72 L16,72 Q14,54 16,42Z" fill="#ede9e3"/>
    <path d="M56,42 Q62,48 60,72 L56,72 Q58,54 56,42Z" fill="#ede9e3"/>
    <path d="M19,22 Q36,10 53,22 Q58,30 56,42 Q46,34 36,34 Q26,34 16,42 Q14,30 19,22Z" fill="#e0dcd4"/>
    <rect x="31" y="34" width="10" height="6" rx="3" fill="#6a3e25"/>
    <ellipse cx="36" cy="26" rx="12" ry="13" fill="#7a4e2d"/>
    <ellipse cx="30" cy="24" rx="1.8" ry="2.2" fill="#3d1a00"/>
    <ellipse cx="42" cy="24" rx="1.8" ry="2.2" fill="#3d1a00"/>
    <path d="M27,20 Q30,18 33,20" stroke="#a09080" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <path d="M39,20 Q42,18 45,20" stroke="#a09080" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
    <path d="M26,23 Q28,22 30,23" stroke="#5a3020" strokeWidth="0.9" fill="none" strokeLinecap="round"/>
    <path d="M42,23 Q44,22 46,23" stroke="#5a3020" strokeWidth="0.9" fill="none" strokeLinecap="round"/>
    <path d="M28,30 Q32,32 36,32 Q40,32 44,30" stroke="#5a3020" strokeWidth="1" fill="none" strokeLinecap="round"/>
    <path d="M24,26 Q22,28 24,32" stroke="#5a3020" strokeWidth="0.7" fill="none" strokeLinecap="round"/>
    <path d="M48,26 Q50,28 48,32" stroke="#5a3020" strokeWidth="0.7" fill="none" strokeLinecap="round"/>
    <path d="M24,27 Q26,30 28,28" stroke="#5a3020" strokeWidth="0.7" fill="none" strokeLinecap="round"/>
    <path d="M48,27 Q46,30 44,28" stroke="#5a3020" strokeWidth="0.7" fill="none" strokeLinecap="round"/>
  </svg>
);

// ─── STATUS TIMELINE ─────────────────────────────────────────────
const StatusTimeline = ({ p }: { p: any }) => {
  const steps = [
    { label: 'Inscription', done: !!p.date_inscription, icon: <UserCheck size={20} /> },
    { label: 'Santé', done: !!p.vacciné && !!p.visite_medicale, icon: <Syringe size={20} /> },
    { label: 'Formation', done: !!p.formation_suivie, icon: <BookOpen size={20} /> },
    { label: 'Visa', done: !!p.visa_obtenu, icon: <Globe size={20} /> },
    {
      label: 'Départ',
      done: !!p.date_depart && new Date(p.date_depart) <= new Date(),
      icon: <Plane size={20} />,
    },
    {
      label: 'Retour',
      done: !!p.date_retour && new Date(p.date_retour) <= new Date(),
      icon: <CheckCircle2 size={20} />,
    },
  ]

  return (
    <div className="w-full overflow-x-auto py-4">
      <div className="relative w-full min-w-[760px] px-3">
        <div className="absolute inset-x-0 top-12 h-1 bg-slate-100" />
        <div className="relative flex items-center justify-between gap-4">
          {steps.map((step, i) => (
            <div key={i} className="flex flex-col items-center gap-3 flex-1 min-w-[120px]">
              <div className="relative z-10">
                <div
                  className={`w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300 ${
                    step.done
                      ? 'bg-emerald-100 text-emerald-600 ring-2 ring-emerald-300'
                      : 'bg-gray-100 text-gray-400 ring-1 ring-gray-200'
                  }`}
                >
                  {step.icon}
                </div>
              </div>
              <span
                className={`text-sm font-black uppercase tracking-[0.15em] text-center leading-none ${
                  step.done ? 'text-emerald-600' : 'text-slate-500'
                }`}
              >
                {step.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
};

const ToggleSwitch = ({ checked, activeColor = "bg-blue-500" }: { checked: boolean, activeColor?: string }) => (
  <div className={`w-12 h-6 flex items-center rounded-full p-1 transition-all duration-300 ease-in-out shadow-inner ${checked ? activeColor : 'bg-gray-300'}`}>
    <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ease-in-out ${checked ? 'translate-x-6' : 'translate-x-0'}`} />
  </div>
);

type AgenceInfo = {
  id?: string
  nom_agence: string
  telephone_agence: string
  adresse_agence: string
  slogan?: string | null
  message_recu?: string | null
  logo_url?: string | null
}

type ReceiptPayment = {
  id: string
  amount: number
  payment_mode: string
  payment_date: string
  recorded_by_name?: string | null
  recorded_by_role?: string | null
}

async function fetchLogoAsBase64(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Impossible de récupérer le logo de l’agence.')
  const blob = await response.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

export default function DetailsPelerin() {
  const id = useSearchParams().get('id')
  const router = useRouter()
  const db = usePowerSync()
  const { profile: workProfile } = useWorkProfile()

  // 🎯 REQUÊTE JOINTURE AUTOMATIQUE : Pèlerin + Agence + Hôtels et Chambres Mecque & Médine
  const { data: queriedPelerin, isLoading: pelerinLoading } = useQuery<any>(
    `SELECT 
        p.*, 
        a.nom_agence AS agence_nom_agence,
        hm.nom AS hotel_mecque_auto,
        cm.numero_chambre AS chambre_mecque_num,
        cm.capacite AS chambre_mecque_cap,
        hmed.nom AS hotel_medine_auto,
        cmed.numero_chambre AS chambre_medine_num,
        cmed.capacite AS chambre_medine_cap
     FROM pelerins p 
     LEFT JOIN agences a ON p.agence_id = a.id 
     LEFT JOIN chambres cm ON p.chambre_mecque_id = cm.id
     LEFT JOIN hotels hm ON cm.hotel_id = hm.id
     LEFT JOIN chambres cmed ON p.chambre_medine_id = cmed.id
     LEFT JOIN hotels hmed ON cmed.hotel_id = hmed.id
     WHERE p.id = ?`,
    [id ?? ''],
  )

  const { data: queriedPayments } = useQuery<any>(
    'SELECT * FROM pelerin_payments WHERE pelerin_id = ? ORDER BY payment_date DESC',
    [id ?? ''],
  )

  const { data: queriedAgence } = useQuery<any>(
    `SELECT a.id, a.nom_agence, a.telephone_agence, a.adresse_agence, a.logo_base64, a.message_recu 
     FROM agences a
     JOIN pelerins p ON p.agence_id = a.id
     WHERE p.id = ?`,
    [id ?? ''],
  )

  const { data: siblingPelerins } = useQuery<{
    id: string
    prenom: string | null
    nom_complet: string | null
    sexe: string | null
    notes: string | null
    campagne: number | string | null
    chambre_mecque_id: string | null
    chambre_medine_id: string | null
  }>(
    `SELECT id, prenom, nom_complet, sexe, notes, campagne, chambre_mecque_id, chambre_medine_id FROM pelerins ORDER BY created_at DESC`
  )

  const [p, setPelerin] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const initialPelerinRef = useRef<any | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [showScanModal, setShowScanModal] = useState(false)
  const [showPdfExportModal, setShowPdfExportModal] = useState(false)
  const [waTemplatesOpen, setWaTemplatesOpen] = useState(false)
  const [trackingShareOpen, setTrackingShareOpen] = useState(false)
  const { amountsVisible } = useHajjAmountPrivacy()
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string; fileName: string } | null>(null)
  const [pdfIncludeFinances, setPdfIncludeFinances] = useState(false)
  const [photoError, setPhotoError] = useState(false)
  const [role, setRole] = useState<string>('staff')

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMode: 'ESPECES',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: ''
  })
  const [showReceiptModal, setShowReceiptModal] = useState(false)
  const [lastReceipt, setLastReceipt] = useState<{
    ref: string
    seal?: string
    verifyUrl?: string
    qrDataUrl?: string
    amount: number
    total: number
    remaining: number
    mode: string
    date: string
    kind: 'single' | 'total'
    recordedByName?: string | null
    recordedByRole?: string | null
    payments: ReceiptPayment[]
  } | null>(null)
  const [agenceInfo, setAgenceInfo] = useState<AgenceInfo>({
    nom_agence: 'Agence Hajj',
    telephone_agence: '',
    adresse_agence: '',
    slogan: null,
    message_recu: 'Les billets et prestations émis sont soumis aux conditions générales de vente. Merci de votre confiance !',
    logo_url: null,
  })

  const formatAmountInput = (value: string) => {
    const digits = value.replace(/\D/g, '')
    if (!digits) return ''
    return Number(digits).toLocaleString('fr-FR').replace(/\u202F/g, '\u00A0')
  }

  const [payments, setPayments] = useState<any[]>([])
  const [savingPayment, setSavingPayment] = useState(false)
  const [updatingDevise, setUpdatingDevise] = useState(false)
  const [savedMorph, setSavedMorph] = useState(false)
  const [mobileTab, setMobileTab] = useState<'dossier' | 'paiements' | 'voyage'>('dossier')
  const { setHideNavbar } = useUI()
  const mobileTopScrolled = useScrolledTopBar(24)

  // Mémorisation locale pour « Consultés récemment » (Recherche mobile & Ctrl+K PC)
  useEffect(() => {
    if (!p?.id) return
    recordRecentPilgrim({
      id: String(p.id),
      prenom: p.prenom || '',
      nom_complet: p.nom_complet || '',
      num_passeport: p.num_passeport || null,
      telephone_pelerin: p.telephone_pelerin || null,
      photo_url: p.photo_url || null,
    })
  }, [p?.id, p?.prenom, p?.nom_complet, p?.num_passeport, p?.telephone_pelerin, p?.photo_url])

  const pelerinDevise: HajjCurrency = normalizeHajjCurrency(p?.devise)
  const deviseSymbol = getHajjCurrencySymbol(pelerinDevise)

  const handleChangeDevise = async (nextDevise: HajjCurrency) => {
    if (!p?.id || nextDevise === pelerinDevise || updatingDevise) return
    setUpdatingDevise(true)
    try {
      const { data, error } = await supabase
        .from('pelerins')
        .update({ devise: nextDevise })
        .eq('id', p.id)
        .select('id')
      requireSupabaseRows(data, error, 'mise à jour de la devise')

      await supabase
        .from('pelerin_payments')
        .update({ devise: nextDevise })
        .eq('pelerin_id', p.id)

      await db.execute('UPDATE pelerins SET devise = ? WHERE id = ?', [nextDevise, p.id]).catch(() => {})
      await db.execute('UPDATE pelerin_payments SET devise = ? WHERE pelerin_id = ?', [nextDevise, p.id]).catch(() => {})

      setPelerin({ ...p, devise: nextDevise })
      setPayments((prev) => prev.map((item) => ({ ...item, devise: nextDevise })))
      nativeToast(`Devise mise à jour (${nextDevise})`, 'success')
    } catch (error: any) {
      console.error('Erreur changement devise', error)
      nativeToast(error?.message || 'Impossible de modifier la devise du pèlerin.', 'error')
    } finally {
      setUpdatingDevise(false)
    }
  }

  useEffect(() => {
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 1024
    setHideNavbar(isMobileViewport && (!!showScanModal || !!showPdfExportModal || !!showReceiptModal))
    return () => setHideNavbar(false)
  }, [showScanModal, showPdfExportModal, showReceiptModal, setHideNavbar])

  useLockBodyScroll(!!showScanModal || !!showPdfExportModal || !!showReceiptModal)

  // Toujours démarrer la fiche pèlerin tout en haut (neutralise la rétention de scroll Next.js sur en-tête sticky)
  useEffect(() => {
    if (typeof window === 'undefined') return
    setMobileTab('dossier')
    const resetToTop = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
      document.documentElement.scrollTop = 0
      document.body.scrollTop = 0
    }
    resetToTop()
    const raf = window.requestAnimationFrame(resetToTop)
    const timer = window.setTimeout(resetToTop, 60)
    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(timer)
    }
  }, [id])

  const handleChange = (field: string, value: any) => {
    if (!p) return
    setPelerin({ ...p, [field]: value })
    setHasUnsavedChanges(true)
  }

  const handleResetUnsaved = () => {
    if (!initialPelerinRef.current) return
    setPelerin({ ...initialPelerinRef.current })
    setHasUnsavedChanges(false)
    nativeToast('Modifications annulées', 'info')
  }

  const handleCopyField = async (value: string | null | undefined, key: string, label: string) => {
    if (!value) return
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(key)
      nativeToast(`${label} copié : ${value}`, 'success')
      window.setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur))
      }, 1500)
    } catch {
      nativeToast('Impossible de copier', 'error')
    }
  }

  const { prevPelerin, nextPelerin, currentPelerinRank, totalCampaignPelerins } = useMemo(() => {
    const list = (siblingPelerins ?? []).filter((item) => {
      if (!p?.campagne) return true
      return String(item.campagne ?? '') === String(p.campagne)
    })
    const idx = list.findIndex((item) => String(item.id) === String(id))
    return {
      prevPelerin: idx > 0 ? list[idx - 1] : null,
      nextPelerin: idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null,
      currentPelerinRank: idx >= 0 ? idx + 1 : null,
      totalCampaignPelerins: list.length,
    }
  }, [siblingPelerins, p?.campagne, id])

  // 🎯 CALCUL UNIFIÉ DES PAIEMENTS (Acompte d'inscription + Versements ajoutés)
  const sumOfRecordedPayments = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0)
  const storedTotalPaid = Number(p?.total_paye || 0)
  // On conserve toujours le total cumulé (qui inclut l'acompte saisi à l'inscription)
  const totalPaid = Math.max(storedTotalPaid, sumOfRecordedPayments)
  // Montant de l'acompte versé lors de l'inscription initiale (s'il n'est pas dans pelerin_payments)
  const initialDeposit = Math.max(0, storedTotalPaid - sumOfRecordedPayments)

  const handleRecordPayment = async (e?: any) => {
    e?.preventDefault()
    if (!p?.id) return

    const amount = Number(paymentForm.amount.replace(/\D/g, ''))
    if (!amount || amount <= 0) {
      nativeToast('Veuillez saisir un montant de paiement valide.', 'warning')
      return
    }

    setSavingPayment(true)

    try {
      // 🎯 Ajoute le nouveau versement au total déjà payé (acompte d'inscription inclus)
      const nextTotalPaid = totalPaid + amount
      const recordedByName = workProfile?.name?.trim() || null
      const recordedByRole = workProfile?.profile_type || null
      const insertedPayment = {
        id: crypto.randomUUID(),
        pelerin_id: p.id,
        amount,
        devise: pelerinDevise,
        payment_date: paymentForm.paymentDate || new Date().toISOString().slice(0, 10),
        payment_mode: paymentForm.paymentMode,
        notes: paymentForm.notes.trim() || null,
        recorded_by_name: recordedByName,
        recorded_by_role: recordedByRole,
        created_at: new Date().toISOString(),
      }
      const { error: paymentError } = await supabase.from('pelerin_payments').insert(insertedPayment)
      if (paymentError) throw paymentError
      const { data: updatedRows, error: updateError } = await supabase
        .from('pelerins')
        .update({ total_paye: nextTotalPaid })
        .eq('id', p.id)
        .select('id')
      requireSupabaseRows(updatedRows, updateError, 'mise à jour du total payé')

      await db.execute(
        'INSERT OR REPLACE INTO pelerin_payments (id, pelerin_id, amount, devise, payment_date, payment_mode, notes, recorded_by_name, recorded_by_role, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [insertedPayment.id, insertedPayment.pelerin_id, insertedPayment.amount, insertedPayment.devise, insertedPayment.payment_date, insertedPayment.payment_mode, insertedPayment.notes, insertedPayment.recorded_by_name, insertedPayment.recorded_by_role, insertedPayment.created_at],
      )
      await db.execute('UPDATE pelerins SET total_paye = ? WHERE id = ?', [nextTotalPaid, p.id])

      setPayments((prev) => [insertedPayment, ...prev.filter((payment) => payment.id !== insertedPayment.id)])
      setPelerin({ ...p, total_paye: nextTotalPaid })
      setLastReceipt({
        ref: `PAY-${Date.now().toString().slice(-8)}`,
        amount,
        total: nextTotalPaid,
        remaining: Math.max(0, totalDue - nextTotalPaid),
        mode: paymentForm.paymentMode,
        date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }),
        kind: 'single',
        recordedByName,
        recordedByRole,
        payments: [insertedPayment],
      })
      setPaymentForm({ amount: '', paymentMode: 'ESPECES', paymentDate: new Date().toISOString().slice(0, 10), notes: '' })
      hapticSuccess()
      setShowReceiptModal(true)

      // Notification temps réel + Push à la Direction (PC & téléphone)
      void notifyDirectorActivity({
        kind: 'payment',
        agenceId: p.agence_id || null,
        subjectName: `${p.prenom || ''} ${p.nom_complet || ''}`.trim() || 'Pèlerin',
        amountLabel: formatHajjMoney(amount, pelerinDevise),
        detail: insertedPayment.payment_mode,
        url: `/hajj/pelerin?id=${p.id}`,
        actorName: recordedByName,
        actorRole: recordedByRole,
      })
    } catch (error: any) {
      console.error('Erreur enregistrement paiement', error)
      nativeToast(error.message || 'Impossible d’enregistrer le paiement.', 'error')
    } finally {
      setSavingPayment(false)
    }
  }

  const saveAdvancedData = async () => {
    if (!p?.id) return
    setUpdating(true)

    try {
      const nextDocumentUrl = p.document_url || null
      const updatedFields = {
        reference: p.reference || null,
        agence_ou_personne_associee: p.agence_ou_personne_associee || null,
        vacciné: p.vacciné ? 1 : 0,
        visite_medicale: p.visite_medicale ? 1 : 0,
        formation_suivie: p.formation_suivie ? 1 : 0,
        date_formation: p.date_formation || null,
        groupe_formation: p.groupe_formation || null,
        hotel_mecque: p.hotel_mecque || null,
        hotel_medine: p.hotel_medine || null,
        hotel_statut: p.hotel_statut ? 1 : 0,
        groupe_encadrement: p.groupe_encadrement || null,
        date_depart: p.date_depart || null,
        date_retour: p.date_retour || null,
        visa_obtenu: p.visa_obtenu ? 1 : 0,
        document_url: nextDocumentUrl,
        notes: p.notes || null,
      }
      const { data, error } = await supabase
        .from('pelerins')
        .update(updatedFields)
        .eq('id', p.id)
        .select('id')
      requireSupabaseRows(data, error, 'mise à jour du dossier')

      await db.execute(
        `UPDATE pelerins SET 
            reference = ?, 
            agence_ou_personne_associee = ?, 
            vacciné = ?, 
            visite_medicale = ?, 
            formation_suivie = ?, 
            date_formation = ?, 
            groupe_formation = ?, 
            hotel_mecque = ?, 
            hotel_medine = ?, 
            hotel_statut = ?, 
            groupe_encadrement = ?, 
            date_depart = ?, 
            date_retour = ?, 
            visa_obtenu = ?, 
            document_url = ?, 
            notes = ? 
         WHERE id = ?`,
        [...Object.values(updatedFields), p.id],
      )
      const savedState = { ...p, document_url: nextDocumentUrl }
      setPelerin(savedState)
      initialPelerinRef.current = savedState
      setHasUnsavedChanges(false)
      hapticSuccess()
      setSavedMorph(true)
      window.setTimeout(() => setSavedMorph(false), 1500)
      nativeToast("Dossier mis à jour avec succès !", "success")
    } catch (error) {
      console.error(error)
      nativeToast("Erreur lors de l'enregistrement du dossier", "error")
    } finally {
      setUpdating(false)
    }
  }

  // Raccourci clavier Ctrl+S / ⌘S pour enregistrer rapidement la fiche pèlerin sur PC
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!updating && p) {
          void saveAdvancedData()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [updating, p])

  useEffect(() => {
    async function getPelerin() {
      if (!id) return
      setLoading(pelerinLoading)
      if (queriedPelerin?.[0]) {
        const current = queriedPelerin[0]
        // 🏨 Auto-remplissage automatique des hôtels si déjà assignés via la page de répartition
        const hotelMecqueFinal = current.hotel_mecque || current.hotel_mecque_auto || ''
        const hotelMedineFinal = current.hotel_medine || current.hotel_medine_auto || ''

        const hydrated = {
          ...current,
          hotel_mecque: hotelMecqueFinal,
          hotel_medine: hotelMedineFinal,
          agences: current.agence_nom_agence ? { nom_agence: current.agence_nom_agence } : undefined
        }
        setPelerin(hydrated)
        initialPelerinRef.current = hydrated
        setHasUnsavedChanges(false)
      }
      const uniquePayments = Array.from(
        new Map((queriedPayments || []).map((payment: any) => [payment.id, payment])).values(),
      )
      setPayments(uniquePayments)
      try {
        const { data: userData } = await getUser()
        if (userData?.user?.id) {
          const { data: profileData } = await supabase.from('profiles').select('role').eq('id', userData.user.id).single()
          if (profileData?.role) setRole(profileData.role)
        }
      } catch (e) { console.error(e) }
    }
    getPelerin()
  }, [id, pelerinLoading, queriedPelerin, queriedPayments])

  useEffect(() => {
    const currentAgence = queriedAgence?.[0]
    if (!p || (!currentAgence && !(p.agences?.nom_agence || p.agence_ou_personne_associee))) return

    let cancelled = false
    const agenceId = currentAgence?.id || p.agence_id
    let resolvedLogo: string | null = currentAgence?.logo_base64 || null
    let cachedMessage: string | null = null

    try {
      if (!resolvedLogo && agenceId) {
        const cachedLogo = localStorage.getItem(`agency_receipt_logo_${agenceId}`)
        if (cachedLogo?.startsWith('data:image')) resolvedLogo = cachedLogo
      }
      if (agenceId) cachedMessage = localStorage.getItem(`agency_receipt_config_${agenceId}`)
    } catch {}

    let parsedMessage: string | null = null
    let parsedSlogan: string | null = null

    if (cachedMessage) {
      try {
        const parsed = JSON.parse(cachedMessage)
        parsedMessage = parsed?.message_recu || null
        parsedSlogan = parsed?.slogan || null
      } catch {
        parsedMessage = null
        parsedSlogan = null
      }
    }

    setAgenceInfo({
      id: currentAgence?.id || p.agence_id || undefined,
      nom_agence: currentAgence?.nom_agence || p.agences?.nom_agence || 'Agence Hajj',
      telephone_agence: currentAgence?.telephone_agence || '',
      adresse_agence: currentAgence?.adresse_agence || '',
      slogan: parsedSlogan,
      message_recu: parsedMessage || currentAgence?.message_recu || 'Les billets et prestations émis sont soumis aux conditions générales de vente. Merci de votre confiance !',
      logo_url: resolvedLogo || null,
    })

    if (!resolvedLogo && agenceId) {
      const { data: storageData } = supabase.storage
        .from('agency-assets')
        .getPublicUrl(`logos/${agenceId}.png`)

      if (storageData?.publicUrl) {
        fetchLogoAsBase64(storageData.publicUrl)
          .then((base64) => {
            if (cancelled) return
            try {
              localStorage.setItem(`agency_receipt_logo_${agenceId}`, base64)
            } catch {}
            setAgenceInfo((previous) => previous.id === agenceId ? { ...previous, logo_url: base64 } : previous)
          })
          .catch(() => {})
      }
    }

    return () => {
      cancelled = true
    }
  }, [queriedAgence, p])

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center font-black text-blue-600 gap-4">
      <Loader2 className="animate-spin text-blue-600" size={48} />
      <span className="tracking-widest text-xs animate-pulse">CHARGEMENT DU DOSSIER EN COURS...</span>
    </div>
  )
  
  if (!p) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="p-10 text-center font-black text-red-400 bg-white rounded-3xl shadow-xl border border-red-100">PÈLERIN INTROUVABLE.</div>
    </div>
  )

  const scanUrl = getPassportPublicUrl(p.document_url)

  // Résolution de l'URL publique de la photo d'identité
  const photoIdentiteUrl = p.photo_url ? getPassportPublicUrl(p.photo_url) : null

  // --- LOGIQUE MÉTIER & CALCULS ---
  const totalDue = Number(p.prix_package || 0)
  const resteAPayer = Math.max(0, totalDue - totalPaid)
  const paiementTermine = totalDue > 0 && resteAPayer <= 0

  let age = null
  if (p.date_naissance) {
    const birthDate = new Date(p.date_naissance)
    const today = new Date()
    age = today.getFullYear() - birthDate.getFullYear()
    const m = today.getMonth() - birthDate.getMonth()
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) age--
  }

  let passeportDanger = false
  let joursRestantsPasseport = 0
  if (p.date_expiration) {
    const diffTime = new Date(p.date_expiration).getTime() - new Date().getTime()
    joursRestantsPasseport = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    if (joursRestantsPasseport < 180) passeportDanger = true
  }

  let joursAvantDepart = null
  if (p.date_depart) {
    const diffTime = new Date(p.date_depart).getTime() - new Date().getTime()
    joursAvantDepart = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
  }

  let statutDynamique = "En préparation"
  let statutColor = "bg-amber-50 text-amber-700 border-amber-200"
  const maintenant = new Date()
  if (p.date_retour && maintenant > new Date(p.date_retour)) {
    statutDynamique = "Retourné"
    statutColor = "bg-slate-100 text-slate-700 border-slate-200"
  } else if (p.date_depart && p.date_retour && maintenant >= new Date(p.date_depart) && maintenant <= new Date(p.date_retour)) {
    statutDynamique = "En voyage"
    statutColor = "bg-indigo-50 text-indigo-700 border-indigo-200"
  } else if (p.visa_obtenu) {
    statutDynamique = "Prêt"
    statutColor = "bg-emerald-50 text-emerald-700 border-emerald-200"
  }

  let niveauRisque = "Faible"
  let risqueColor = "text-emerald-600 bg-emerald-50 border-emerald-100"
  if (passeportDanger || (joursAvantDepart !== null && joursAvantDepart < 15 && !p.visa_obtenu)) {
    niveauRisque = "Élevé"
    risqueColor = "text-red-600 bg-red-50 border-red-100 animate-pulse"
  } else if (!p.vacciné || !p.visite_medicale || !p.sur_plateforme_gov) {
    niveauRisque = "Moyen"
    risqueColor = "text-orange-600 bg-orange-50 border-orange-100"
  }

  const etapesCalcul = [
    !!p.date_inscription,
    (!!p.vacciné && !!p.visite_medicale),
    !!p.formation_suivie,
    !!p.visa_obtenu,
    (!!p.date_depart && new Date(p.date_depart) <= new Date()),
    (!!p.date_retour && new Date(p.date_retour) <= new Date())
  ]
  const etapesReussies = etapesCalcul.filter(Boolean).length
  const pourcentageProgression = Math.round((etapesReussies / etapesCalcul.length) * 100)

  const messageWhatsApp = `Bonjour, voici un point sur le suivi de votre dossier Hajj. Statut : ${statutDynamique}. Reste à payer : ${formatHajjMoney(resteAPayer, pelerinDevise)}.`
  const urlWhatsApp = p.telephone_pelerin ? `https://wa.me/${p.telephone_pelerin.replace(/\s+/g, '')}?text=${encodeURIComponent(messageWhatsApp)}` : '#'

  const genreNettoye = (p.sexe || p.genre || '').toLowerCase()
  const estFemme = genreNettoye.startsWith('f')
  const estVieux = age !== null && age > 50

  const handleGenerateSingleReceipt = async (paymentItem: {
    id: string
    amount: number
    payment_mode?: string
    payment_date?: string
    recorded_by_name?: string | null
    recorded_by_role?: string | null
  }) => {
    const amt = Number(paymentItem.amount || 0)
    if (amt <= 0) return
    const dateFormatted = paymentItem.payment_date
      ? new Date(paymentItem.payment_date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
      : new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
    const signed = await buildSignedReceiptMeta({
      kind: 'single',
      campagne: p.campagne,
      pelerinId: String(p.id),
      pelerinName: `${p.prenom || ''} ${p.nom_complet || p.nom || ''}`.trim() || 'Pèlerin',
      numPasseport: p.num_passeport,
      paymentId: String(paymentItem.id),
      paymentDate: dateFormatted,
      amount: amt,
      devise: pelerinDevise,
      agenceName: agenceInfo.nom_agence,
    })
    setLastReceipt({
      ref: signed.ref,
      seal: signed.seal,
      verifyUrl: signed.verifyUrl,
      qrDataUrl: signed.qrDataUrl,
      amount: amt,
      total: totalPaid,
      remaining: Math.max(0, totalDue - totalPaid),
      mode: paymentItem.payment_mode || 'ESPECES',
      date: dateFormatted,
      kind: 'single',
      recordedByName: paymentItem.recorded_by_name || null,
      recordedByRole: paymentItem.recorded_by_role || null,
      payments: [
        {
          id: String(paymentItem.id),
          amount: amt,
          payment_mode: paymentItem.payment_mode || 'ESPECES',
          payment_date: paymentItem.payment_date || '',
          recorded_by_name: paymentItem.recorded_by_name || null,
          recorded_by_role: paymentItem.recorded_by_role || null,
        },
      ],
    })
    setShowReceiptModal(true)
  }

  const handleGenerateTotalReceipt = async () => {
    const allPayments: ReceiptPayment[] = payments.map((payment) => ({
      id: String(payment.id),
      amount: Number(payment.amount || 0),
      payment_mode: payment.payment_mode || 'AUTRE',
      payment_date: payment.payment_date || '',
      recorded_by_name: payment.recorded_by_name || null,
      recorded_by_role: payment.recorded_by_role || null,
    }))

    if (initialDeposit > 0) {
      allPayments.push({
        id: 'initial-deposit',
        amount: initialDeposit,
        payment_mode: 'Acompte initial',
        payment_date: p.date_inscription || '',
        recorded_by_name: p.created_by_name || null,
        recorded_by_role: p.created_by_role || null,
      })
    }

    allPayments.sort((first, second) => first.payment_date.localeCompare(second.payment_date))

    if (allPayments.length === 0) return

    const dateFormatted = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
    const signed = await buildSignedReceiptMeta({
      kind: 'total',
      campagne: p.campagne,
      pelerinId: String(p.id),
      pelerinName: `${p.prenom || ''} ${p.nom_complet || p.nom || ''}`.trim() || 'Pèlerin',
      numPasseport: p.num_passeport,
      paymentDate: dateFormatted,
      amount: totalPaid,
      devise: pelerinDevise,
      agenceName: agenceInfo.nom_agence,
    })

    setLastReceipt({
      ref: signed.ref,
      seal: signed.seal,
      verifyUrl: signed.verifyUrl,
      qrDataUrl: signed.qrDataUrl,
      amount: totalPaid,
      total: totalPaid,
      remaining: Math.max(0, totalDue - totalPaid),
      mode: 'Récapitulatif',
      date: dateFormatted,
      kind: 'total',
      recordedByName: workProfile?.name?.trim() || null,
      recordedByRole: workProfile?.profile_type || null,
      payments: allPayments,
    })
    setShowReceiptModal(true)
  }

  function buildPelerinRecuHTML(): string {
    const modePaiementLabel: Record<string, string> = {
      ESPECES: 'Espèces (Caisse)',
      ORANGE_MONEY: 'Orange Money',
      MOOV_MONEY: 'Moov Money',
      WAVE: 'Wave',
      VIREMENT: 'Virement / Chèque',
      CARTE: 'Carte bancaire',
      AUTRE: 'Autre',
    }

    const amount = lastReceipt?.amount ?? (Number(paymentForm.amount.replace(/\D/g, '')) || 0)
    const date = lastReceipt?.date || new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
    const ref = lastReceipt?.ref || `PAY-${Date.now().toString().slice(-8)}`
    const isTotalReceipt = lastReceipt?.kind === 'total'
    const totalVerse = totalPaid
    const remaining = Math.max(0, totalDue - totalVerse)

    return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>Reçu ${ref}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: Arial, sans-serif; background: #fff; color: #0f172a; margin: 0; padding: 0; }
  .box { max-width: 520px; margin: 0 auto; padding: 18px 18px 12px; }
  .header { text-align: center; padding-bottom: 14px; border-bottom: 1px solid #0f172a; margin-bottom: 14px; }
  .logo { max-height: 58px; max-width: 165px; object-fit: contain; display: inline-block; margin-bottom: 10px; }
  .title { font-size: 18px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase; }
  .sub { font-size: 11px; color: #475569; margin-top: 4px; line-height: 1.4; }
  .badge { display: inline-block; margin-top: 10px; background: #0f172a; color: #fff; font-size: 10px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; padding: 4px 12px; border-radius: 6px; }
  .meta { display: flex; justify-content: space-between; font-size: 11px; color: #64748b; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 6px 0; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
  .label { color: #64748b; width: 48%; }
  .value { text-align: right; font-weight: 700; color: #0f172a; }
  .summary { margin-top: 16px; background: #f8fafc; border-radius: 8px; padding: 14px; border: 1px solid #e2e8f0; }
  .total-line { display: flex; justify-content: space-between; align-items: center; }
  .amount { font-size: 22px; font-weight: 800; }
  .footer { margin-top: 18px; text-align: center; font-size: 10px; color: #64748b; line-height: 1.5; }
  @media print { @page { margin: 0.7cm; size: auto; } body { background: #fff; } .box { width: 100%; padding: 0; } }
</style>
</head>
<body>
  <div class="box">
    <div class="header">
      ${agenceInfo.logo_url ? `<img src="${agenceInfo.logo_url}" alt="Logo agence" class="logo" />` : ''}
      <div class="title">${agenceInfo.nom_agence || 'Agence Hajj'}</div>
      ${agenceInfo.slogan ? `<div style="font-size:11px;font-weight:600;color:#475569;margin-top:2px">${agenceInfo.slogan}</div>` : ''}
      <div class="sub">${agenceInfo.adresse_agence || ''}${agenceInfo.telephone_agence ? ` • ${agenceInfo.telephone_agence}` : ''}</div>
      <div class="badge">${isTotalReceipt ? 'Reçu récapitulatif des paiements' : 'Reçu de paiement'}</div>
    </div>

    <div class="meta">
      <span>Réf: <strong>${ref}</strong></span>
      <span>${date}</span>
    </div>

    <table>
      <tr><td colspan="2" style="padding: 10px 0 6px; font-size: 9px; font-weight: 700; color: #94a3b8; letter-spacing: 1px; text-transform: uppercase; border-bottom:1px solid #e2e8f0;">Pèlerin</td></tr>
      <tr><td class="label">Nom</td><td class="value">${`${p.prenom || ''} ${p.nom_complet || p.nom || ''}`.trim() || 'Pèlerin'}</td></tr>
      <tr><td class="label">Passeport</td><td class="value">${p.num_passeport || '-'}</td></tr>
      <tr><td class="label">Référence</td><td class="value">${p.reference || '-'}</td></tr>

      <tr><td colspan="2" style="padding: 10px 0 6px; font-size: 9px; font-weight: 700; color: #94a3b8; letter-spacing: 1px; text-transform: uppercase; border-bottom:1px solid #e2e8f0;">${isTotalReceipt ? 'Détail de tous les paiements' : 'Paiement'}</td></tr>
      <tr><td class="label">Service</td><td class="value">${p.nom_package || 'Package Hajj'}</td></tr>
      ${isTotalReceipt
        ? (lastReceipt?.payments || []).map((payment, index) => {
            const byText = formatAuthorInline(payment.recorded_by_name, payment.recorded_by_role)
            return `<tr><td class="label">Versement ${index + 1}<br/><span style="font-size:10px">${payment.payment_date ? new Date(payment.payment_date).toLocaleDateString('fr-FR') : '-'} · ${modePaiementLabel[payment.payment_mode] || payment.payment_mode}${byText ? `<br/>Par ${byText}` : ''}</span></td><td class="value">${formatHajjMoney(payment.amount, pelerinDevise)}</td></tr>`
          }).join('')
        : `<tr><td class="label">Mode</td><td class="value">${modePaiementLabel[lastReceipt?.mode || paymentForm.paymentMode] || lastReceipt?.mode || paymentForm.paymentMode}</td></tr>
           ${formatAuthorInline(lastReceipt?.recordedByName || workProfile?.name, lastReceipt?.recordedByRole || workProfile?.profile_type) ? `<tr><td class="label">Encaissé par</td><td class="value">${formatAuthorInline(lastReceipt?.recordedByName || workProfile?.name, lastReceipt?.recordedByRole || workProfile?.profile_type)}</td></tr>` : ''}
           <tr><td class="label">Montant reçu</td><td class="value">${formatHajjMoney(amount, pelerinDevise)}</td></tr>`}
      ${isTotalReceipt && formatAuthorInline(lastReceipt?.recordedByName || workProfile?.name, lastReceipt?.recordedByRole || workProfile?.profile_type)
        ? `<tr><td class="label">Édité par</td><td class="value">${formatAuthorInline(lastReceipt?.recordedByName || workProfile?.name, lastReceipt?.recordedByRole || workProfile?.profile_type)}</td></tr>`
        : ''}
      <tr><td class="label">Total payé</td><td class="value">${formatHajjMoney(totalVerse, pelerinDevise)}</td></tr>
      <tr><td class="label">Reste à payer</td><td class="value">${formatHajjMoney(remaining, pelerinDevise)}</td></tr>
    </table>

    <div class="summary">
      <div class="total-line">
        <span style="font-size:12px;font-weight:700;text-transform:uppercase; color:#0f172a">${isTotalReceipt ? 'Total des paiements' : 'Montant reçu'}</span>
        <span class="amount">${formatHajjMoney(amount, pelerinDevise)}</span>
      </div>
    </div>

    ${lastReceipt?.qrDataUrl || lastReceipt?.seal ? `
    <div style="margin-top:14px;padding:12px;border-radius:10px;border:1px solid #e2e8f0;background:#f8fafc;display:flex;align-items:center;gap:12px;">
      ${lastReceipt?.qrDataUrl ? `<img src="${lastReceipt.qrDataUrl}" alt="QR d'authenticité" style="width:74px;height:74px;border-radius:6px;background:#fff;padding:4px;border:1px solid #e2e8f0;flex-shrink:0;" />` : ''}
      <div style="text-align:left;min-width:0;">
        <div style="font-size:10px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;color:#0f172a;">Reçu officiel certifié</div>
        ${lastReceipt?.seal ? `<div style="font-size:12px;font-weight:800;color:#2563eb;font-family:monospace;margin-top:2px;">Sceau : ${lastReceipt.seal}</div>` : ''}
        <div style="font-size:10px;color:#64748b;margin-top:3px;line-height:1.35;">Scannez ce QR Code pour vérifier l’authenticité et le montant exact de ce reçu.</div>
      </div>
    </div>` : ''}

    <div class="footer">
      ${agenceInfo.message_recu || 'Les billets et prestations émis sont soumis aux conditions générales de vente. Merci de votre confiance !'}
    </div>
  </div>
</body>
</html>`
  }

  const handlePrintReceipt = () => {
    const iframe = document.createElement('iframe')
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (!doc) return
    doc.open()
    doc.write(buildPelerinRecuHTML())
    doc.close()
    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => document.body.removeChild(iframe), 1200)
    }, 350)
  }

  const handleShareReceiptWhatsApp = async () => {
    const amount = lastReceipt?.amount ?? (Number(paymentForm.amount.replace(/\D/g, '')) || 0)
    const ref = lastReceipt?.ref || `PAY-${Date.now().toString().slice(-8)}`
    const date = lastReceipt?.date || new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
    const isTotalReceipt = lastReceipt?.kind === 'total'
    const authorLine = formatAuthorInline(lastReceipt?.recordedByName || workProfile?.name, lastReceipt?.recordedByRole || workProfile?.profile_type)
    const messageText = `🧾 *${isTotalReceipt ? 'REÇU RÉCAPITULATIF' : 'REÇU DE PAIEMENT'} — ${agenceInfo.nom_agence}*\n📋 Réf: ${ref} | 📅 ${date}\n👤 Pèlerin: ${`${p.prenom || ''} ${p.nom_complet || p.nom || ''}`.trim() || 'Pèlerin'}\n💰 ${isTotalReceipt ? 'Total payé' : 'Montant reçu'}: ${formatHajjMoney(amount, pelerinDevise)}${authorLine ? `\n✍️ ${isTotalReceipt ? 'Édité par' : 'Encaissé par'}: ${authorLine}` : ''}${isTotalReceipt ? `\n🧾 Nombre de versements: ${lastReceipt?.payments.length || 0}` : ''}\n✅ Merci pour votre confiance !`

    const rawDigits = (p.telephone_pelerin || '').replace(/\D/g, '')
    const waNumber = rawDigits.length === 8 ? `223${rawDigits}` : rawDigits

    const html2canvas = (await import('html2canvas')).default
    const iframe = document.createElement('iframe')
    iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:500px;height:auto;border:none;visibility:hidden'
    document.body.appendChild(iframe)

    const iDoc = iframe.contentDocument || iframe.contentWindow?.document
    if (!iDoc) return
    iDoc.open(); iDoc.write(buildPelerinRecuHTML()); iDoc.close()
    await new Promise(r => setTimeout(r, 600))

    const canvas = await html2canvas(iDoc.body, { scale: 2, useCORS: true, backgroundColor: '#ffffff', width: 500 })
    document.body.removeChild(iframe)

    canvas.toBlob(async (blob) => {
      if (!blob) return
      const file = new File([blob], `recu-${ref}.png`, { type: 'image/png' })

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `Reçu ${ref}`, text: messageText })
          return
        } catch {
          // ignore and fallback
        }
      }

      const { saveBlobToDevice } = await import('@/lib/nativeShare')
      await saveBlobToDevice({
        blob,
        fileName: `recu-${ref}.png`,
        mimeType: 'image/png',
      })

      setTimeout(() => {
        const targetUrl = waNumber ? `https://wa.me/${waNumber}?text=${encodeURIComponent(messageText)}` : `https://wa.me/?text=${encodeURIComponent(messageText)}`
        window.open(targetUrl, '_blank')
      }, 400)
    }, 'image/png', 0.95)
  }

  // 📄 EXPORT PDF HAUTE DÉFINITION CONÇU POUR LE PÈLERIN
  const exporterFichePelerinPDF = async (mode: 'save' | 'share' = 'save') => {
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ])
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
      const nomAgence = p.agences?.nom_agence || 'AGENCE HAJJ & OMRA'

      // En-tête officiel
      doc.setFillColor(30, 41, 59)
      doc.rect(0, 0, 210, 40, 'F')
      doc.setFillColor(217, 119, 6)
      doc.rect(0, 40, 210, 2, 'F')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(20)
      doc.setTextColor(255, 255, 255)
      doc.text(nomAgence.toUpperCase(), 105, 16, { align: 'center' })

      doc.setFontSize(11)
      doc.setTextColor(253, 224, 71)
      doc.text('FICHE OFFICIELLE DE SUIVI DU PÈLERIN', 105, 24, { align: 'center' })

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.5)
      doc.setTextColor(203, 213, 225)
      doc.text(`Document édité le ${new Date().toLocaleDateString('fr-FR')}  •  Campagne ${p.campagne || 'En cours'}`, 105, 32, { align: 'center' })

      // Cadre Pèlerin
      doc.setFillColor(248, 250, 252)
      doc.setDrawColor(226, 232, 240)
      doc.roundedRect(14, 48, 182, 38, 3, 3, 'FD')

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(14)
      doc.setTextColor(15, 23, 42)
      doc.text(`${(p.prenom || '').toUpperCase()} ${p.nom_complet.toUpperCase()}`, 20, 58)

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(71, 85, 105)
      doc.text(`Passeport : ${p.num_passeport || '-'}   |   Téléphone : ${p.telephone_pelerin || '-'}`, 20, 65)
      doc.text(`Genre : ${estFemme ? 'Femme' : 'Homme'}   |   Âge : ${age !== null ? `${age} ans` : '-'}   |   Réf : ${p.reference || '-'}`, 20, 72)
      doc.text(`Statut général : ${statutDynamique.toUpperCase()}`, 20, 79)

      // Section 1 : Étapes et Formalités
      autoTable(doc, {
        startY: 92,
        head: [['Formalité / Étape', 'Statut', 'Observations']],
        body: [
          ['Inscription administrative', p.date_inscription ? 'Validée' : 'En attente', p.date_inscription ? `Le ${new Date(p.date_inscription).toLocaleDateString('fr-FR')}` : '-'],
          ['Carnet de Vaccination', p.vacciné ? 'À jour (OK)' : 'Non renseigné', 'Requis pour entrée KSA'],
          ['Visite Médicale', p.visite_medicale ? 'Effectuée (OK)' : 'En attente', 'Aptitude physique'],
          ['Formation aux rituels', p.formation_suivie ? 'Suivie (OK)' : 'En attente', p.groupe_formation ? `Groupe: ${p.groupe_formation}` : '-'],
          ['Visa Hajj / Nusuk', p.visa_obtenu ? 'Délivré (OK)' : 'En cours d’instruction', 'Autorisation officielle'],
        ],
        theme: 'striped',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
        styles: { fontSize: 8, cellPadding: 2.5 },
        margin: { left: 14, right: 14 },
      })

      // Section 2 : Hébergements et Logistique
      // @ts-expect-error autoTable plugin
      const endY1 = doc.lastAutoTable.finalY + 8

      const meccaHotelText = p.hotel_mecque_auto || p.hotel_mecque || 'En cours d’attribution'
      const meccaRoomText = p.chambre_mecque_num ? `Chambre N° ${p.chambre_mecque_num}` : '-'
      const medinaHotelText = p.hotel_medine_auto || p.hotel_medine || 'En cours d’attribution'
      const medinaRoomText = p.chambre_medine_num ? `Chambre N° ${p.chambre_medine_num}` : '-'

      autoTable(doc, {
        startY: endY1,
        head: [['Ville / Étape', 'Hôtel Assigné', 'Chambre / Logement']],
        body: [
          ['La Mecque (Makkah)', meccaHotelText, meccaRoomText],
          ['Médine (Madinah)', medinaHotelText, medinaRoomText],
          ['Guide / Encadrement', p.groupe_encadrement || 'Non spécifié', '-'],
          ['Vol Aller', p.date_depart ? new Date(p.date_depart).toLocaleString('fr-FR') : 'Non programmé', '-'],
          ['Vol Retour', p.date_retour ? new Date(p.date_retour).toLocaleString('fr-FR') : 'Non programmé', '-'],
        ],
        theme: 'striped',
        headStyles: { fillColor: [37, 99, 235], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
        styles: { fontSize: 8, cellPadding: 2.5 },
        margin: { left: 14, right: 14 },
      })

      // Section 3 : Finances (Conditionnelle)
      // @ts-expect-error autoTable plugin
      let nextY = doc.lastAutoTable.finalY + 8

      if (pdfIncludeFinances) {
        autoTable(doc, {
          startY: nextY,
          head: [['Package / Forfait', 'Montant Total', 'Total Réglé', 'Reste à Payer']],
          body: [
            [
              p.nom_package || 'Forfait Standard',
              formatHajjMoneyPdf(totalDue, pelerinDevise),
              formatHajjMoneyPdf(totalPaid, pelerinDevise),
              formatHajjMoneyPdf(resteAPayer, pelerinDevise),
            ]
          ],
          theme: 'grid',
          headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8.5 },
          styles: { fontSize: 8.5, cellPadding: 3, fontStyle: 'bold' },
          margin: { left: 14, right: 14 },
        })

        // @ts-expect-error autoTable plugin
        nextY = doc.lastAutoTable.finalY + 8
      }

      // Section 4 : Notes et remarques
      const cleanPdfNotes = stripFamilyMeta(p.notes)
      if (cleanPdfNotes) {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(9)
        doc.setTextColor(30, 41, 59)
        doc.text('NOTES ET CONSIGNES PARTICULIÈRES :', 14, nextY + 2)

        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8)
        doc.setTextColor(71, 85, 105)
        const splitNotes = doc.splitTextToSize(cleanPdfNotes, 182)
        doc.text(splitNotes, 14, nextY + 8)
      }

      // Pied de page
      doc.setDrawColor(226, 232, 240)
      doc.line(14, 282, 196, 282)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(148, 163, 184)
      doc.text(`${nomAgence.toUpperCase()}  •  Plateforme de Gestion Hajj & Omra`, 105, 287, { align: 'center' })

      const pdfName = `Fiche Pelerin ${(p.prenom || '').trim()} ${p.nom_complet.trim()}.pdf`.replace(/\s+/g, ' ')
      const pdfBlob = doc.output('blob')
      if (mode === 'share') {
        await shareBlobNatively({
          blob: pdfBlob,
          fileName: pdfName,
          title: `Fiche Pèlerin — ${p.prenom} ${p.nom_complet}`,
          mimeType: 'application/pdf',
        })
        hapticSuccess()
        nativeToast('PDF prêt au partage', 'success')
      } else {
        await saveBlobToDevice({
          blob: pdfBlob,
          fileName: pdfName,
          mimeType: 'application/pdf',
        })
        hapticSuccess()
        nativeToast('PDF enregistré dans vos fichiers', 'success')
      }
      setShowPdfExportModal(false)
    } catch (err) {
      console.error(err)
      nativeToast("Erreur lors de l'exportation du PDF.", "error")
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 md:bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] md:from-slate-100 md:via-slate-50 md:to-white dark:bg-[#0E1014] dark:md:bg-none pb-28 md:pb-16">
      {/* =================================================================== */}
      {/* 📱 VERSION MOBILE NATIVE — EN-TÊTE BLANC PUR (`md:hidden`)          */}
      {/* =================================================================== */}
      <div className="md:hidden">
        {/* 1. BARRE SUPÉRIEURE FLOTTANTE STYLE iOS (complète en haut, puis uniquement les icônes aux coins au scroll) */}
        <div
          className={`px-4 py-3 sticky top-0 z-40 flex items-center justify-between gap-2 transition-colors duration-200 ${
            mobileTopScrolled
              ? 'bg-transparent dark:bg-transparent border-b border-transparent pointer-events-none'
              : 'bg-white border-b border-slate-100'
          }`}
        >
          <Link
            href="/hajj/liste-pelerins"
            aria-label="Retour à la liste"
            className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-all duration-200 shrink-0 pointer-events-auto ${
              mobileTopScrolled ? 'ap-float-icon' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <ArrowLeft size={18} />
          </Link>

          <div
            className={`min-w-0 flex-1 text-center px-1 transition-all duration-200 ${
              mobileTopScrolled
                ? 'opacity-0 -translate-y-1.5 pointer-events-none'
                : 'opacity-100 translate-y-0'
            }`}
          >
            <p className="text-sm font-black text-slate-900 truncate leading-tight">
              {p.prenom} {p.nom_complet}
            </p>
            <p className="text-[10px] font-bold text-slate-400 truncate">
              {statutDynamique} • {HAJJ_CURRENCY_MAP[pelerinDevise].shortLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={saveAdvancedData}
            disabled={updating}
            aria-label="Enregistrer"
            className={`h-10 rounded-full text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition-all duration-200 disabled:opacity-50 shrink-0 cursor-pointer pointer-events-auto ${
              mobileTopScrolled
                ? savedMorph
                  ? 'w-10 ap-float-icon-primary'
                  : 'w-10 ap-float-icon-primary'
                : savedMorph
                  ? 'px-3.5 bg-[#2563EB] text-white'
                  : 'px-3.5 bg-slate-900 text-white'
            }`}
          >
            {updating ? (
              <Loader2 size={15} className="animate-spin" />
            ) : savedMorph ? (
              <Check size={15} strokeWidth={3} />
            ) : (
              <Save size={15} />
            )}
            {!mobileTopScrolled && <span>{savedMorph ? 'OK' : 'Enreg.'}</span>}
          </button>
        </div>

        {/* 2. CARTE IDENTITÉ BLANCHE ÉPURÉE (Style iOS Contact Card) */}
        <div className="bg-white px-5 pt-5 pb-5 border-b border-slate-100">
          <div className="flex flex-col items-center text-center">
            <div
              className={`w-20 h-20 rounded-3xl border-2 shadow-sm overflow-hidden flex items-center justify-center ${
                estFemme ? 'bg-pink-50 border-pink-100' : 'bg-blue-50 border-blue-100'
              }`}
            >
              {photoIdentiteUrl && !photoError ? (
                <img
                  src={photoIdentiteUrl}
                  alt={`Photo de ${p.nom_complet}`}
                  className="w-full h-full object-cover"
                  onError={() => setPhotoError(true)}
                />
              ) : estFemme ? (
                estVieux ? <AvatarFemmeVieille size={76} /> : <AvatarFemmeJeune size={76} />
              ) : (
                estVieux ? <AvatarHommeVieux size={76} /> : <AvatarHommeJeune size={76} />
              )}
            </div>

            <h1 className="text-xl font-black text-slate-900 tracking-tight mt-3 leading-snug">
              {p.prenom ? `${p.prenom} ` : ''}
              {p.nom_complet}
            </h1>

            {p.telephone_pelerin && (
              <p className="text-xs font-semibold text-slate-500 mt-0.5 tabular-nums">
                {p.telephone_pelerin}
              </p>
            )}

            {/* Mentions de statut épurées sans excès de cartes */}
            <div className="flex items-center justify-center gap-3 flex-wrap mt-3 text-xs font-bold">
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${statutColor}`}>
                {statutDynamique}
              </span>
              <span className="text-slate-400 flex items-center gap-1 text-[11px] font-bold">
                <AlertTriangle size={12} strokeWidth={1.7} /> Risque {niveauRisque}
              </span>
              <span className={`text-[11px] font-extrabold uppercase tracking-wider ${HAJJ_CURRENCY_MAP[pelerinDevise].badgeClass}`}>
                · {HAJJ_CURRENCY_MAP[pelerinDevise].shortLabel}
              </span>
            </div>

            <p className="text-[11px] font-semibold text-slate-400 mt-2.5">
              Réf : <span className="text-slate-700 font-bold">{p.reference || '—'}</span> •{' '}
              <span className="text-slate-700 font-bold">{p.nom_package || 'Sur Mesure'}</span>
            </p>
          </div>

          {/* 4 Actions rapides circulaires (1 tap) */}
          <div className="mt-5 grid grid-cols-4 gap-2">
            {p.telephone_pelerin ? (
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setWaTemplatesOpen(true)
                }}
                className="flex flex-col items-center gap-1.5 py-2 rounded-2xl bg-emerald-50/80 text-emerald-700 active:scale-95 transition cursor-pointer"
              >
                <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                  <MessageCircle size={18} />
                </div>
                <span className="text-[11px] font-bold">WhatsApp</span>
              </button>
            ) : (
              <div className="flex flex-col items-center gap-1.5 py-2 rounded-2xl bg-slate-50 text-slate-300 opacity-60">
                <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center">
                  <MessageCircle size={18} />
                </div>
                <span className="text-[11px] font-bold">WhatsApp</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowScanModal(true)}
              className="flex flex-col items-center gap-1.5 py-2 rounded-2xl bg-indigo-50/80 text-indigo-700 active:scale-95 transition cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                <Eye size={18} />
              </div>
              <span className="text-[11px] font-bold">Passeport</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPdfExportModal(true)}
              className="flex flex-col items-center gap-1.5 py-2 rounded-2xl bg-blue-50/80 text-blue-700 active:scale-95 transition cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                <Download size={18} />
              </div>
              <span className="text-[11px] font-bold">Fiche PDF</span>
            </button>

            <Link
              href={`/hajj/modifier-pelerin?id=${p.id}`}
              className="flex flex-col items-center gap-1.5 py-2 rounded-2xl bg-slate-100/90 text-slate-700 active:scale-95 transition"
            >
              <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-xs">
                <Pencil size={17} />
              </div>
              <span className="text-[11px] font-bold">Modifier</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticTap()
              setTrackingShareOpen(true)
            }}
            className="mt-2.5 w-full h-10 rounded-2xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200/80 dark:border-[#2A303E] text-slate-700 dark:text-[#CBD5E1] text-xs font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
          >
            <Link2 size={15} className="text-blue-600 dark:text-[#60A5FA]" />
            <span>Partager le lien privé de suivi pèlerin</span>
          </button>
        </div>

        {/* 3. ONGLETS SEGMENTÉS NATIFS (flux normal sans sticky glitch au scroll) */}
        <div className="bg-slate-50 px-5 pt-4 pb-2">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-200/75 dark:!bg-[#161920] dark:border dark:border-[#242935] rounded-2xl">
            <button
              type="button"
              onClick={() => setMobileTab('dossier')}
              className={`h-10 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mobileTab === 'dossier' ? 'bg-white text-slate-900 dark:!bg-[#2563EB] dark:!text-white shadow-xs' : 'text-slate-600 dark:!text-[#9AA3B2]'
              }`}
            >
              <User size={14} className={mobileTab === 'dossier' ? 'text-blue-600 dark:!text-white' : 'text-slate-400'} />
              <span>Dossier</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('paiements')}
              className={`h-10 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mobileTab === 'paiements' ? 'bg-white text-slate-900 dark:!bg-[#2563EB] dark:!text-white shadow-xs' : 'text-slate-600 dark:!text-[#9AA3B2]'
              }`}
            >
              <CreditCard size={14} className={mobileTab === 'paiements' ? 'text-emerald-600 dark:!text-white' : 'text-slate-400'} />
              <span>Paiements</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('voyage')}
              className={`h-10 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mobileTab === 'voyage' ? 'bg-white text-slate-900 dark:!bg-[#2563EB] dark:!text-white shadow-xs' : 'text-slate-600 dark:!text-[#9AA3B2]'
              }`}
            >
              <Plane size={14} className={mobileTab === 'voyage' ? 'text-indigo-600 dark:!text-white' : 'text-slate-400'} />
              <span>Voyage</span>
            </button>
          </div>
        </div>

        {/* 4. CONTENU DES ONGLETS MOBILE */}
        <div className="px-5 space-y-4">
          {mobileTab === 'dossier' && (
            <>
              {/* Progression compacte 6 étapes en grille 3x2 (zéro scroll horizontal) */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900">Progression</h2>
                  <span className="text-xs font-black text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full tabular-nums">
                    {etapesReussies}/6 • {pourcentageProgression}%
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                    style={{ width: `${pourcentageProgression}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Inscription', done: !!p.date_inscription, icon: <UserCheck size={16} /> },
                    { label: 'Santé', done: !!p.vacciné && !!p.visite_medicale, icon: <Syringe size={16} /> },
                    { label: 'Formation', done: !!p.formation_suivie, icon: <BookOpen size={16} /> },
                    { label: 'Visa', done: !!p.visa_obtenu, icon: <Globe size={16} /> },
                    { label: 'Départ', done: !!p.date_depart && new Date(p.date_depart) <= new Date(), icon: <Plane size={16} /> },
                    { label: 'Retour', done: !!p.date_retour && new Date(p.date_retour) <= new Date(), icon: <CheckCircle2 size={16} /> },
                  ].map((st, idx) => (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1.5 text-center ${
                        st.done
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                          : 'bg-slate-50 border-slate-100 text-slate-400'
                      }`}
                    >
                      {st.icon}
                      <span className="text-[10px] font-black leading-tight">{st.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Identité & Passeport */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 space-y-3">
                <h2 className="text-sm font-black text-slate-900">Identité & Passeport</h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-slate-50 rounded-2xl p-3.5">
                    <p className="text-[10px] font-black uppercase text-slate-400">Âge</p>
                    <p className="text-base font-black text-slate-900 mt-0.5">
                      {age !== null ? `${age} ans` : '--'}
                    </p>
                  </div>
                  <div className="bg-slate-50 rounded-2xl p-3.5">
                    <p className="text-[10px] font-black uppercase text-slate-400">N° Passeport</p>
                    <p className="text-sm font-black font-mono text-slate-900 mt-1 truncate">
                      {p.num_passeport || '--'}
                    </p>
                  </div>
                  <div
                    className={`col-span-2 rounded-2xl p-3.5 border ${
                      passeportDanger
                        ? 'bg-rose-50 border-rose-200'
                        : 'bg-slate-50 border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-[10px] font-black uppercase ${passeportDanger ? 'text-rose-500' : 'text-slate-400'}`}>
                        Expiration Passeport
                      </p>
                      <p className={`text-sm font-black tabular-nums ${passeportDanger ? 'text-rose-600' : 'text-slate-900'}`}>
                        {p.date_expiration ? new Date(p.date_expiration).toLocaleDateString('fr-FR') : '--'}
                      </p>
                    </div>
                    {passeportDanger && (
                      <p className="text-[11px] font-bold text-rose-600 mt-1">
                        ⚠️ Moins de 6 mois de validité restants
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Formalités Sanitaires & Formation (liste style Réglages iOS) */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs overflow-hidden">
                <div className="px-5 pt-4 pb-2">
                  <h2 className="text-sm font-black text-slate-900">Santé & Formation</h2>
                </div>
                <div className="divide-y divide-slate-100">
                  <div
                    onClick={() => handleChange('vacciné', !p.vacciné)}
                    className="px-5 py-4 flex items-center justify-between gap-3 active:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Syringe size={18} strokeWidth={1.65} className="text-emerald-600 shrink-0" />
                      <span className="text-sm font-bold text-slate-800">Carnet de Vaccination</span>
                    </div>
                    <ToggleSwitch checked={!!p.vacciné} activeColor="bg-emerald-500" />
                  </div>

                  <div
                    onClick={() => handleChange('visite_medicale', !p.visite_medicale)}
                    className="px-5 py-4 flex items-center justify-between gap-3 active:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <UserCheck size={18} strokeWidth={1.65} className="text-emerald-600 shrink-0" />
                      <span className="text-sm font-bold text-slate-800">Visite Médicale</span>
                    </div>
                    <ToggleSwitch checked={!!p.visite_medicale} activeColor="bg-emerald-500" />
                  </div>

                  <div
                    onClick={() => handleChange('formation_suivie', !p.formation_suivie)}
                    className="px-5 py-4 flex items-center justify-between gap-3 active:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <BookOpen size={18} strokeWidth={1.65} className="text-amber-600 shrink-0" />
                      <span className="text-sm font-bold text-slate-800">Formation suivie</span>
                    </div>
                    <ToggleSwitch checked={!!p.formation_suivie} activeColor="bg-orange-500" />
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">
                      Date formation
                    </label>
                    <input
                      type="date"
                      value={p.date_formation || ''}
                      onChange={(e) => handleChange('date_formation', e.target.value)}
                      className="w-full h-11 px-3 bg-slate-50 rounded-xl font-bold text-xs border border-slate-200 outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">
                      Groupe
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: Convoi A"
                      value={p.groupe_formation || ''}
                      onChange={(e) => handleChange('groupe_formation', e.target.value)}
                      className="w-full h-11 px-3 bg-slate-50 rounded-xl font-bold text-xs border border-slate-200 outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              </div>

              {/* Groupe Familial & Lien Mahram (#9) */}
              <FamilyMahramCard
                pelerin={p}
                allPelerins={siblingPelerins ?? []}
                onNotesUpdated={(nextNotes) => {
                  setPelerin((prev: any) => (prev ? { ...prev, notes: nextNotes } : prev))
                }}
              />

              {/* Notes & Consignes */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900">Notes & Consignes</h2>
                  <VoiceMicButton
                    onTranscript={(spoken) => {
                      const clean = stripFamilyMeta(p.notes)
                      const nextPlain = clean ? `${clean} ${spoken}` : spoken
                      handleChange('notes', mergeFamilyMetaIntoNotes(nextPlain, parseFamilyMeta(p.notes)))
                    }}
                    className="w-8 h-8 rounded-full"
                    size={14}
                    ariaLabel="Dicter une note"
                  />
                </div>
                <textarea
                  rows={3}
                  value={stripFamilyMeta(p.notes)}
                  onChange={(e) =>
                    handleChange('notes', mergeFamilyMetaIntoNotes(e.target.value, parseFamilyMeta(p.notes)))
                  }
                  placeholder="Régime alimentaire, demandes particulières, observations médicales…"
                  className="w-full p-3.5 bg-slate-50 rounded-2xl font-medium text-sm border border-slate-200 focus:bg-white focus:border-blue-600 outline-none transition resize-none"
                />
              </div>

              <button
                type="button"
                onClick={saveAdvancedData}
                disabled={updating}
                className="w-full h-12 rounded-2xl bg-slate-900 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
              >
                {updating ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                <span>Enregistrer les modifications</span>
              </button>
            </>
          )}

          {mobileTab === 'paiements' && (
            <>
              {/* Carte Balance Comptable Fintech */}
              <div className="bg-slate-900 text-white rounded-3xl p-5 shadow-md space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      Reste à payer
                    </span>
                    <ClientPrivacyToggleButton variant="blue" compact className="!h-7 !px-2" />
                  </div>
                  <div className="inline-flex items-center gap-1 bg-white/10 p-1 rounded-xl">
                    {HAJJ_CURRENCIES.map((cur) => (
                      <button
                        key={cur.code}
                        type="button"
                        disabled={updatingDevise}
                        onClick={() => handleChangeDevise(cur.code)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition cursor-pointer disabled:opacity-50 ${
                          pelerinDevise === cur.code
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-300'
                        }`}
                      >
                        {cur.code === 'FCFA' ? 'CFA' : cur.symbol}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="text-3xl font-black tabular-nums tracking-tight leading-none">
                  {amountsVisible ? (
                    <>
                      {resteAPayer.toLocaleString('fr-FR').replace(/\u202F/g, '\u00A0')}{' '}
                      <span className="text-sm font-bold text-slate-400">{deviseSymbol}</span>
                    </>
                  ) : (
                    <span>••••••</span>
                  )}
                </p>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-bold text-slate-400">
                    <span>Encaissement</span>
                    <span className="text-emerald-400 font-black tabular-nums">
                      {amountsVisible
                        ? `${totalDue > 0 ? Math.min(100, Math.round((totalPaid / totalDue) * 100)) : 0}%`
                        : '••%'}
                    </span>
                  </div>
                  <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-400 h-full rounded-full transition-all duration-500"
                      style={{ width: `${amountsVisible && totalDue > 0 ? Math.min(100, (totalPaid / totalDue) * 100) : 0}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-3.5 border-t border-white/10">
                  <div>
                    <p className="text-[11px] text-slate-400 font-semibold">Forfait fixé</p>
                    <p className="text-sm font-black tabular-nums mt-0.5">
                      {amountsVisible ? formatHajjMoney(totalDue, pelerinDevise, { compact: true }) : '••••••'}
                    </p>
                  </div>
                  <div className="border-l border-white/10 pl-4">
                    <p className="text-[11px] text-emerald-400 font-semibold">Déjà versé</p>
                    <p className="text-sm font-black text-emerald-400 tabular-nums mt-0.5">
                      {amountsVisible ? formatHajjMoney(totalPaid, pelerinDevise, { compact: true }) : '••••••'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Formulaire Nouveau Versement */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 space-y-4">
                <h2 className="text-sm font-black text-slate-900">
                  Nouveau versement ({deviseSymbol})
                </h2>

                <form onSubmit={handleRecordPayment} className="space-y-3.5">
                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 block mb-1.5">
                      Montant ({deviseSymbol})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm({ ...paymentForm, amount: formatAmountInput(e.target.value) })}
                      placeholder={pelerinDevise === 'FCFA' ? 'Ex : 500 000' : 'Ex : 1 500'}
                      className="w-full h-12 px-4 rounded-2xl border border-slate-200 bg-slate-50 text-base font-black text-slate-900 outline-none focus:bg-white focus:border-blue-600 transition"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-400 block mb-1.5">
                        Mode
                      </label>
                      <select
                        value={paymentForm.paymentMode}
                        onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold outline-none focus:border-blue-600"
                      >
                        <option value="ESPECES">Espèces</option>
                        <option value="VIREMENT">Virement</option>
                        <option value="CARTE">Carte</option>
                        <option value="AUTRE">Autre</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-400 block mb-1.5">
                        Date
                      </label>
                      <input
                        type="date"
                        value={paymentForm.paymentDate}
                        onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                        className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingPayment}
                    className="w-full h-12 rounded-2xl bg-emerald-600 active:bg-emerald-700 text-white text-sm font-black shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
                  >
                    {savingPayment ? <Loader2 size={16} className="animate-spin" /> : 'Enregistrer le paiement'}
                  </button>
                </form>
              </div>

              {/* Historique des versements */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900">
                    Historique ({payments.length + (initialDeposit > 0 ? 1 : 0)})
                  </h2>
                </div>

                {payments.length === 0 && initialDeposit <= 0 ? (
                  <p className="text-xs text-slate-400 font-medium text-center py-6">
                    Aucun versement enregistré pour le moment.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 -mx-5">
                    {payments.map((item) => {
                      const roleLabel = formatProfileRoleLabel(item.recorded_by_role)
                      return (
                        <div key={item.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-black text-slate-900 tabular-nums">
                              {formatHajjMoney(Number(item.amount || 0), pelerinDevise)}
                            </p>
                            <p className="text-xs text-slate-400 font-medium mt-0.5">
                              {item.payment_mode} • {item.payment_date || '-'}
                            </p>
                            {item.recorded_by_name && (
                              <p className="text-[11px] text-slate-600 font-semibold mt-1 flex items-center gap-1.5 flex-wrap">
                                <span>
                                  Par <strong className="text-slate-900">{item.recorded_by_name}</strong>
                                </span>
                                {roleLabel && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase ${getProfileRoleBadgeClass(
                                      item.recorded_by_role,
                                    )}`}
                                  >
                                    {roleLabel}
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                          <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full shrink-0">
                            Reçu
                          </span>
                        </div>
                      )
                    })}

                    {initialDeposit > 0 && (
                      <div className="px-5 py-3.5 bg-blue-50/30 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-900 tabular-nums">
                            {formatHajjMoney(initialDeposit, pelerinDevise)}
                          </p>
                          <p className="text-xs text-slate-500 font-medium mt-0.5">
                            Acompte à l'inscription •{' '}
                            {p.date_inscription ? new Date(p.date_inscription).toLocaleDateString('fr-FR') : '-'}
                          </p>
                          {p.created_by_name && (
                            <p className="text-[11px] text-slate-600 font-semibold mt-1 flex items-center gap-1.5 flex-wrap">
                              <span>
                                Par <strong className="text-slate-900">{p.created_by_name}</strong>
                              </span>
                              {formatProfileRoleLabel(p.created_by_role) && (
                                <span
                                  className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase ${getProfileRoleBadgeClass(
                                    p.created_by_role,
                                  )}`}
                                >
                                  {formatProfileRoleLabel(p.created_by_role)}
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] font-black text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full shrink-0">
                          Initial
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {(payments.length > 0 || initialDeposit > 0) && (
                  <button
                    type="button"
                    onClick={handleGenerateTotalReceipt}
                    className="w-full h-12 rounded-2xl bg-slate-900 text-white text-xs font-black uppercase tracking-wide flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
                  >
                    <Receipt size={16} />
                    <span>Générer le reçu total</span>
                  </button>
                )}
              </div>
            </>
          )}

          {mobileTab === 'voyage' && (
            <>
              {/* Hébergements KSA */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-slate-900">Hôtels & Chambres</h2>
                  {(p.chambre_mecque_id || p.chambre_medine_id) && (
                    <span className="text-[10px] font-black bg-purple-50 text-purple-700 px-2.5 py-1 rounded-full">
                      Auto-attribué
                    </span>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-black uppercase text-slate-400">
                        Hôtel La Mecque
                      </label>
                      {p.chambre_mecque_num && (
                        <span className="text-[10px] font-black bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
                          Chambre {p.chambre_mecque_num}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Nom Hôtel La Mecque"
                      value={p.hotel_mecque || ''}
                      onChange={(e) => handleChange('hotel_mecque', e.target.value)}
                      className="w-full h-12 px-4 bg-slate-50 rounded-2xl font-bold text-sm border border-slate-200 outline-none focus:bg-white focus:border-purple-500 transition"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-black uppercase text-slate-400">
                        Hôtel Médine
                      </label>
                      {p.chambre_medine_num && (
                        <span className="text-[10px] font-black bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
                          Chambre {p.chambre_medine_num}
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      placeholder="Nom Hôtel Médine"
                      value={p.hotel_medine || ''}
                      onChange={(e) => handleChange('hotel_medine', e.target.value)}
                      className="w-full h-12 px-4 bg-slate-50 rounded-2xl font-bold text-sm border border-slate-200 outline-none focus:bg-white focus:border-purple-500 transition"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 block mb-1.5">
                      Guide / Encadreur
                    </label>
                    <input
                      type="text"
                      placeholder="Nom du Guide assigné"
                      value={p.groupe_encadrement || ''}
                      onChange={(e) => handleChange('groupe_encadrement', e.target.value)}
                      className="w-full h-12 px-4 bg-slate-50 rounded-2xl font-bold text-sm border border-slate-200 outline-none focus:bg-white focus:border-purple-500 transition"
                    />
                  </div>

                  <div
                    onClick={() => handleChange('hotel_statut', !p.hotel_statut)}
                    className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl cursor-pointer active:bg-slate-100"
                  >
                    <span className="text-xs font-bold text-slate-700">Chambres validées et attribuées</span>
                    <ToggleSwitch checked={!!p.hotel_statut} activeColor="bg-purple-500" />
                  </div>
                </div>
              </div>

              {/* Plan de Vol & Visa */}
              <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-5 space-y-4">
                <h2 className="text-sm font-black text-slate-900">Plan de Vol & Visa</h2>

                {joursAvantDepart !== null && joursAvantDepart > 0 && (
                  <div className="bg-indigo-50/70 border border-indigo-100 p-3.5 rounded-2xl flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                      <Clock size={18} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black uppercase text-indigo-400">Compte à rebours</p>
                      <p className="text-xs font-black text-indigo-900">
                        {joursAvantDepart} jour{joursAvantDepart > 1 ? 's' : ''} avant le départ
                      </p>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 block mb-1.5">
                      Vol Aller
                    </label>
                    <input
                      type="datetime-local"
                      value={p.date_depart ? p.date_depart.slice(0, 16) : ''}
                      onChange={(e) => handleChange('date_depart', e.target.value)}
                      className="w-full h-12 px-4 bg-slate-50 rounded-2xl font-bold text-sm border border-slate-200 outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-black uppercase text-slate-400 block mb-1.5">
                      Vol Retour
                    </label>
                    <input
                      type="datetime-local"
                      value={p.date_retour ? p.date_retour.slice(0, 16) : ''}
                      onChange={(e) => handleChange('date_retour', e.target.value)}
                      className="w-full h-12 px-4 bg-slate-50 rounded-2xl font-bold text-sm border border-slate-200 outline-none focus:bg-white focus:border-indigo-500"
                    />
                  </div>

                  <div
                    onClick={() => handleChange('visa_obtenu', !p.visa_obtenu)}
                    className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl cursor-pointer active:bg-slate-100"
                  >
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                      <ShieldCheck size={16} className="text-indigo-600" /> Visa Hajj obtenu
                    </span>
                    <ToggleSwitch checked={!!p.visa_obtenu} activeColor="bg-indigo-600" />
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={saveAdvancedData}
                disabled={updating}
                className="w-full h-12 rounded-2xl bg-slate-900 text-white font-black text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition disabled:opacity-50 cursor-pointer"
              >
                {updating ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                <span>Enregistrer les modifications</span>
              </button>
            </>
          )}

          {/* 5. PIED DE FICHE PERMANENT : AGENCE & TRAÇABILITÉ D'ENREGISTREMENT */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-xs p-4 space-y-3">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <span className="text-[11px] font-bold text-slate-400">Agence</span>
              <span className="text-xs font-black text-slate-800 uppercase truncate">
                {p.agences?.nom_agence || 'Aucune agence rattachée'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <UserCheck size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Dossier enregistré par
                </p>
                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                  <p className="text-sm font-black text-slate-900 truncate">
                    {p.created_by_name || 'Non renseigné (dossier antérieur)'}
                  </p>
                  {p.created_by_name && formatProfileRoleLabel(p.created_by_role) && (
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[9px] font-black uppercase ${getProfileRoleBadgeClass(
                        p.created_by_role,
                      )}`}
                    >
                      {formatProfileRoleLabel(p.created_by_role)}
                    </span>
                  )}
                </div>
                {p.created_at && (
                  <p className="text-[11px] font-medium text-slate-400 mt-0.5">
                    Le {new Date(p.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* 💻 VERSION PC / TABLETTE — ESPRIT MOBILE ADAPTÉ GRAND ÉCRAN         */}
      {/*    Conteneur centré max-w-[1140px] : zéro étirement sur grand écran */}
      {/* =================================================================== */}
      {(() => {
        const missingPoints: string[] = []
        if (passeportDanger) missingPoints.push('Passeport < 6 mois')
        if (!scanUrl) missingPoints.push('Scan passeport manquant')
        if (!p.vacciné) missingPoints.push('Vaccination')
        if (!p.visite_medicale) missingPoints.push('Visite médicale')
        if (!p.visa_obtenu) missingPoints.push('Visa en attente')

        const pcQuickPresets: Array<{ label: string; value: number }> =
          pelerinDevise === 'FCFA'
            ? [
                { label: '+100 000 F', value: 100000 },
                { label: '+500 000 F', value: 500000 },
                { label: '+1 000 000 F', value: 1000000 },
                ...(resteAPayer > 0 ? [{ label: 'Solder', value: resteAPayer }] : []),
              ]
            : [
                { label: `+100 ${deviseSymbol}`, value: 100 },
                { label: `+500 ${deviseSymbol}`, value: 500 },
                ...(resteAPayer > 0 ? [{ label: 'Solder', value: resteAPayer }] : []),
              ]

        const pctEncaisse = totalDue > 0 ? Math.min(100, Math.round((totalPaid / totalDue) * 100)) : 0

        return (
          <div className="hidden md:block max-w-[1140px] mx-auto px-6 py-6 pb-24 space-y-5">
            {/* Barre supérieure compacte : Retour + Enchaînement Précédent / Suivant */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Link
                  href="/hajj/liste-pelerins"
                  className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-blue-600 hover:border-blue-200 text-xs font-bold shadow-2xs transition"
                >
                  <ArrowLeft size={14} />
                  <span>Retour aux dossiers</span>
                </Link>
                {currentPelerinRank !== null && totalCampaignPelerins > 0 && (
                  <span className="text-xs font-semibold text-slate-400 tabular-nums">
                    Dossier {currentPelerinRank} / {totalCampaignPelerins}
                    {p.campagne ? ` · Campagne ${p.campagne}` : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {prevPelerin ? (
                  <Link
                    href={`/hajj/pelerin?id=${prevPelerin.id}`}
                    onMouseEnter={() => router.prefetch(`/hajj/pelerin?id=${prevPelerin.id}`)}
                    title={`${prevPelerin.prenom || ''} ${prevPelerin.nom_complet || ''}`.trim()}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-2xs transition"
                  >
                    <ChevronLeft size={14} />
                    <span>Précédent</span>
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-slate-100/70 border border-slate-200/60 text-slate-300 text-xs font-bold cursor-not-allowed">
                    <ChevronLeft size={14} />
                    <span>Précédent</span>
                  </span>
                )}

                {nextPelerin ? (
                  <Link
                    href={`/hajj/pelerin?id=${nextPelerin.id}`}
                    onMouseEnter={() => router.prefetch(`/hajj/pelerin?id=${nextPelerin.id}`)}
                    title={`${nextPelerin.prenom || ''} ${nextPelerin.nom_complet || ''}`.trim()}
                    className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold shadow-2xs transition"
                  >
                    <span>Suivant</span>
                    <ChevronRight size={14} />
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 h-9 px-3 rounded-xl bg-slate-100/70 border border-slate-200/60 text-slate-300 text-xs font-bold cursor-not-allowed">
                    <span>Suivant</span>
                    <ChevronRight size={14} />
                  </span>
                )}

                <button
                  type="button"
                  onClick={saveAdvancedData}
                  disabled={updating}
                  className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-xs font-black shadow-xs transition cursor-pointer disabled:opacity-50 ${
                    hasUnsavedChanges
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {updating ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{hasUnsavedChanges ? 'Enregistrer*' : 'Enregistrer'}</span>
                </button>
              </div>
            </div>

            {/* Grille équilibrée 2 colonnes : 340px fixe à gauche (sticky) + contenu principal proportionné à droite */}
            <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-6 items-start">
              {/* ── COLONNE GAUCHE FIXE (340px — zéro étirement) ── */}
              <aside className="lg:sticky lg:top-6 space-y-4">
                {/* 1. Carte Identité Contact (finition Apple/Linear sobre & raffinée) */}
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.14)] overflow-hidden">
                  {/* Bande architecturale douce + badge statut discret */}
                  <div className="h-20 bg-gradient-to-br from-slate-100 via-blue-50/80 to-slate-100/70 dark:bg-none dark:bg-[#1B202B] border-b border-slate-100 dark:border-[#242935] px-4 pt-3.5 flex items-start justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      {p.campagne ? `Hajj ${p.campagne}` : 'Fiche pèlerin'}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${statutColor}`}>
                      {statutDynamique}
                    </span>
                  </div>

                  <div className="px-5 pb-5">
                    <div className="flex flex-col items-center text-center -mt-11">
                      <button
                        type="button"
                        onClick={() => {
                          if (!photoIdentiteUrl || photoError) return
                          setLightboxImage({
                            src: photoIdentiteUrl,
                            title: `${p.prenom || ''} ${p.nom_complet || ''}`.trim(),
                            fileName: `${`${p.prenom || ''} ${p.nom_complet || ''}`.trim() || 'Pelerin'} - Photo.jpg`,
                          })
                        }}
                        title={photoIdentiteUrl && !photoError ? 'Cliquer pour agrandir la photo' : undefined}
                        className={`w-[88px] h-[88px] rounded-[1.4rem] ring-4 ring-white shadow-md overflow-hidden flex items-center justify-center transition ${
                          photoIdentiteUrl && !photoError ? 'cursor-zoom-in hover:scale-[1.03]' : ''
                        } ${estFemme ? 'bg-rose-50' : 'bg-blue-50'}`}
                      >
                        {photoIdentiteUrl && !photoError ? (
                          <img
                            src={photoIdentiteUrl}
                            alt={`Photo de ${p.nom_complet}`}
                            className="w-full h-full object-cover object-top"
                            onError={() => setPhotoError(true)}
                          />
                        ) : estFemme ? (
                          estVieux ? <AvatarFemmeVieille size={84} /> : <AvatarFemmeJeune size={84} />
                        ) : (
                          estVieux ? <AvatarHommeVieux size={84} /> : <AvatarHommeJeune size={84} />
                        )}
                      </button>

                      <h1 className="text-[19px] font-black text-slate-950 tracking-tight mt-3 leading-snug">
                        {p.prenom ? `${p.prenom} ` : ''}
                        {p.nom_complet}
                      </h1>

                      {p.telephone_pelerin && (
                        <button
                          type="button"
                          onClick={() => void handleCopyField(p.telephone_pelerin, 'tel', 'Téléphone')}
                          title="Cliquer pour copier le téléphone"
                          className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 tabular-nums transition cursor-pointer"
                        >
                          <span>{p.telephone_pelerin}</span>
                          {copiedKey === 'tel' ? (
                            <Check size={12} className="text-emerald-600" />
                          ) : (
                            <Copy size={11} className="text-slate-400" />
                          )}
                        </button>
                      )}

                      {/* Pastille explicite de complétude */}
                      <div className="mt-3 flex items-center justify-center gap-1.5 flex-wrap">
                        <span
                          title={missingPoints.length > 0 ? `À compléter : ${missingPoints.join(', ')}` : 'Tous les éléments clés sont validés'}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 ${
                            missingPoints.length === 0
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                              : passeportDanger
                              ? 'bg-rose-50 text-rose-700 border-rose-200/80'
                              : 'bg-slate-50 text-slate-700 border-slate-200/90'
                          }`}
                        >
                          {missingPoints.length === 0 ? (
                            <>
                              <CheckCircle2 size={12} /> Dossier prêt
                            </>
                          ) : (
                            <>
                              <span className={`w-1.5 h-1.5 rounded-full ${passeportDanger ? 'bg-rose-500' : 'bg-amber-500'}`} />
                              {missingPoints.length} élément{missingPoints.length > 1 ? 's' : ''} à compléter
                            </>
                          )}
                        </span>
                      </div>

                      <div className="mt-3 w-full grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-left">
                        <button
                          type="button"
                          onClick={() => p.reference && void handleCopyField(p.reference, 'ref', 'Référence')}
                          className="px-2.5 py-2 rounded-xl bg-slate-50/90 hover:bg-slate-100/80 border border-slate-100 transition cursor-pointer text-left min-w-0"
                        >
                          <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400">Référence</span>
                          <span className="mt-0.5 flex items-center gap-1 text-xs font-black text-slate-800 truncate">
                            <span className="truncate">{p.reference || '—'}</span>
                            {p.reference && copiedKey === 'ref' && <Check size={10} className="text-emerald-600 shrink-0" />}
                          </span>
                        </button>
                        <div className="px-2.5 py-2 rounded-xl bg-slate-50/90 border border-slate-100 min-w-0">
                          <span className="block text-[9.5px] font-bold uppercase tracking-wider text-slate-400">Offre</span>
                          <span className="mt-0.5 block text-xs font-black text-slate-800 truncate">
                            {p.nom_package || 'Sur Mesure'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 4 Actions rapides raffinées et homogènes */}
                    <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-4 gap-2">
                      {p.telephone_pelerin ? (
                        <button
                          type="button"
                          onClick={() => setWaTemplatesOpen(true)}
                          className="flex flex-col items-center gap-1.5 py-2.5 rounded-2xl bg-slate-50/80 hover:bg-emerald-50 border border-slate-200/70 hover:border-emerald-200 text-slate-700 hover:text-emerald-700 hover:-translate-y-0.5 transition-all cursor-pointer"
                        >
                          <span className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                            <MessageCircle size={15} />
                          </span>
                          <span className="text-[10px] font-bold">WhatsApp</span>
                        </button>
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-100 text-slate-300">
                          <span className="w-8 h-8 rounded-full bg-slate-200 text-slate-400 flex items-center justify-center">
                            <MessageCircle size={15} />
                          </span>
                          <span className="text-[10px] font-bold">WhatsApp</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowScanModal(true)}
                        className="relative flex flex-col items-center gap-1.5 py-2.5 rounded-2xl bg-slate-50/80 hover:bg-blue-50 border border-slate-200/70 hover:border-blue-200 text-slate-700 hover:text-blue-700 hover:-translate-y-0.5 transition-all cursor-pointer"
                      >
                        <span
                          className={`absolute top-2 right-2 w-2 h-2 rounded-full ring-2 ring-white ${
                            scanUrl ? 'bg-emerald-500' : 'bg-amber-400'
                          }`}
                          title={scanUrl ? 'Scan passeport joint' : 'Aucun scan passeport'}
                        />
                        <span className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-xs">
                          <FileCheck size={15} />
                        </span>
                        <span className="text-[10px] font-bold">Passeport</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowPdfExportModal(true)}
                        className="flex flex-col items-center gap-1.5 py-2.5 rounded-2xl bg-slate-50/80 hover:bg-slate-100 border border-slate-200/70 text-slate-700 hover:-translate-y-0.5 transition-all cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-xs">
                          <QrCode size={15} />
                        </span>
                        <span className="text-[10px] font-bold">PDF & QR</span>
                      </button>

                      <Link
                        href={`/hajj/modifier-pelerin?id=${p.id}`}
                        className="flex flex-col items-center gap-1.5 py-2.5 rounded-2xl bg-slate-50/80 hover:bg-slate-100 border border-slate-200/70 text-slate-700 hover:-translate-y-0.5 transition-all"
                      >
                        <span className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-800 flex items-center justify-center shadow-xs">
                          <Pencil size={14} />
                        </span>
                        <span className="text-[10px] font-bold">Modifier</span>
                      </Link>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTrackingShareOpen(true)}
                      className="mt-2.5 w-full h-9 rounded-xl bg-slate-50 hover:bg-blue-50/70 dark:bg-[#1E222B] border border-slate-200/80 dark:border-[#2A303E] text-slate-700 dark:text-[#CBD5E1] hover:text-blue-700 text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Link2 size={14} className="text-blue-600 dark:text-[#60A5FA]" />
                      <span>Lien privé de suivi pèlerin</span>
                    </button>
                  </div>
                </div>

                {/* 2. Carte Balance Comptable sobre & raffinée (ardoise #0F172A) */}
                <div className="bg-[#0F172A] dark:bg-[#161920] text-white rounded-3xl p-5 shadow-[0_12px_30px_-14px_rgba(15,23,42,0.45)] dark:shadow-none ring-1 ring-white/10 dark:ring-[#242935] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10.5px] font-black uppercase tracking-wider text-slate-400">
                        Reste à payer
                      </span>
                      <ClientPrivacyToggleButton variant="blue" compact className="!h-7 !px-2" />
                    </div>
                    <div className="inline-flex items-center gap-0.5 bg-white/10 p-0.5 rounded-xl">
                      {HAJJ_CURRENCIES.map((cur) => (
                        <button
                          key={cur.code}
                          type="button"
                          disabled={updatingDevise}
                          onClick={() => handleChangeDevise(cur.code)}
                          className={`px-2 py-1 rounded-lg text-[10.5px] font-black transition cursor-pointer disabled:opacity-50 ${
                            pelerinDevise === cur.code
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-300 hover:bg-white/10'
                          }`}
                          title={`Passer ce pèlerin en ${cur.label}`}
                        >
                          {cur.code === 'FCFA' ? 'CFA' : cur.symbol}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-[28px] font-black tabular-nums tracking-tight leading-none text-white">
                    {!amountsVisible ? (
                      <span>••••••</span>
                    ) : resteAPayer > 0 ? (
                      <>
                        {resteAPayer.toLocaleString('fr-FR').replace(/\u202F/g, '\u00A0')}{' '}
                        <span className="text-xs font-bold text-slate-400">{deviseSymbol}</span>
                      </>
                    ) : (
                      <span className="text-emerald-400">Soldé</span>
                    )}
                  </p>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold text-slate-400">
                      <span>Encaissement</span>
                      <span className="text-emerald-400 font-black tabular-nums">
                        {amountsVisible ? `${pctEncaisse}%` : '••%'}
                      </span>
                    </div>
                    <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-400 h-full rounded-full transition-all duration-500"
                        style={{ width: `${amountsVisible ? pctEncaisse : 0}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3.5 border-t border-white/10">
                    <div>
                      <p className="text-[10.5px] text-slate-400 font-semibold">Forfait fixé</p>
                      <p className="text-xs font-black tabular-nums mt-0.5 text-slate-100">
                        {amountsVisible ? formatHajjMoney(totalDue, pelerinDevise, { compact: true }) : '••••••'}
                      </p>
                    </div>
                    <div className="border-l border-white/10 pl-3">
                      <p className="text-[10.5px] text-emerald-400 font-semibold">Déjà versé</p>
                      <p className="text-xs font-black text-emerald-400 tabular-nums mt-0.5">
                        {amountsVisible ? formatHajjMoney(totalPaid, pelerinDevise, { compact: true }) : '••••••'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 3. Traçabilité compacte (Agence + Auteur) */}
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <span className="text-[11px] font-semibold text-slate-400">Agence</span>
                    <span className="font-bold text-slate-800 uppercase truncate">
                      {p.agences?.nom_agence || 'Non rattachée'}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-400 shrink-0">Enregistré par</span>
                    <div className="text-right min-w-0">
                      <p className="font-bold text-slate-800 truncate">
                        {p.created_by_name || 'Dossier antérieur'}
                      </p>
                      {p.created_at && (
                        <p className="text-[10.5px] text-slate-400 mt-0.5">
                          {new Date(p.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </aside>

              {/* ── COLONNE DROITE (Contenu segmenté façon mobile, max ~770px) ── */}
              <div className="min-w-0 space-y-5">
                {/* Barre d'onglets segmentés style Apple / mobile clair (léger & raffiné) */}
                <div className="bg-slate-200/70 p-1 rounded-2xl grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => setMobileTab('dossier')}
                    className={`h-10 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      mobileTab === 'dossier'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <User size={14} className={mobileTab === 'dossier' ? 'text-blue-600' : 'text-slate-400'} />
                    <span>Dossier</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                        mobileTab === 'dossier' ? 'bg-blue-50 text-blue-700' : 'bg-white/60 text-slate-500'
                      }`}
                    >
                      {etapesReussies}/6
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileTab('paiements')}
                    className={`h-10 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      mobileTab === 'paiements'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <CreditCard size={14} className={mobileTab === 'paiements' ? 'text-blue-600' : 'text-slate-400'} />
                    <span>Paiements</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                        mobileTab === 'paiements' ? 'bg-blue-50 text-blue-700' : 'bg-white/60 text-slate-500'
                      }`}
                    >
                      {payments.length + (initialDeposit > 0 ? 1 : 0)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileTab('voyage')}
                    className={`h-10 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      mobileTab === 'voyage'
                        ? 'bg-white text-slate-950 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Plane size={14} className={mobileTab === 'voyage' ? 'text-blue-600' : 'text-slate-400'} />
                    <span>Voyage & Hôtels</span>
                  </button>
                </div>

                {/* ONGLET 1 : DOSSIER */}
                {mobileTab === 'dossier' && (
                  <div className="space-y-5">
                    {/* Progression 6 étapes */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-black text-slate-900">Progression du dossier</h2>
                        <span className="text-xs font-black text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full tabular-nums">
                          {etapesReussies}/6 • {pourcentageProgression}%
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                          style={{ width: `${pourcentageProgression}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-3 xl:grid-cols-6 gap-2">
                        {[
                          { label: 'Inscription', done: !!p.date_inscription, icon: <UserCheck size={15} /> },
                          { label: 'Santé', done: !!p.vacciné && !!p.visite_medicale, icon: <Syringe size={15} /> },
                          { label: 'Formation', done: !!p.formation_suivie, icon: <BookOpen size={15} /> },
                          { label: 'Visa', done: !!p.visa_obtenu, icon: <Globe size={15} /> },
                          { label: 'Départ', done: !!p.date_depart && new Date(p.date_depart) <= new Date(), icon: <Plane size={15} /> },
                          { label: 'Retour', done: !!p.date_retour && new Date(p.date_retour) <= new Date(), icon: <CheckCircle2 size={15} /> },
                        ].map((st, idx) => (
                          <div
                            key={idx}
                            className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 text-center ${
                              st.done
                                ? 'bg-emerald-50/75 border-emerald-200 text-emerald-700'
                                : 'bg-slate-50 border-slate-100 text-slate-400'
                            }`}
                          >
                            {st.icon}
                            <span className="text-[10.5px] font-bold leading-tight">{st.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Identité & Passeport */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-black text-slate-900">Identité & Passeport</h2>
                        <button
                          type="button"
                          onClick={() => setShowScanModal(true)}
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg border transition cursor-pointer inline-flex items-center gap-1.5 ${
                            scanUrl
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                          }`}
                        >
                          <FileCheck size={13} />
                          <span>{scanUrl ? 'Voir le scan joint' : 'Ajouter un scan'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div className="bg-slate-50/90 border border-slate-100 rounded-xl p-3.5">
                          <p className="text-[10px] font-black uppercase text-slate-400">Âge</p>
                          <p className="text-base font-black text-slate-900 mt-1 tabular-nums">
                            {age !== null ? `${age} ans` : '--'}
                          </p>
                        </div>

                        <div className="bg-slate-50/90 border border-slate-100 rounded-xl p-3.5">
                          <p className="text-[10px] font-black uppercase text-slate-400">N° Passeport</p>
                          {p.num_passeport ? (
                            <button
                              type="button"
                              onClick={() => void handleCopyField(p.num_passeport, 'pp', 'Passeport')}
                              title="Cliquer pour copier le passeport"
                              className="mt-1 inline-flex items-center gap-1.5 text-sm font-black font-mono text-slate-900 hover:text-blue-600 transition cursor-pointer max-w-full"
                            >
                              <span className="truncate">{p.num_passeport}</span>
                              {copiedKey === 'pp' ? (
                                <Check size={13} className="text-emerald-600 shrink-0" />
                              ) : (
                                <Copy size={12} className="text-slate-400 shrink-0" />
                              )}
                            </button>
                          ) : (
                            <p className="text-sm font-bold text-slate-400 mt-1">--</p>
                          )}
                        </div>

                        <div
                          className={`rounded-xl p-3.5 border ${
                            passeportDanger
                              ? 'bg-rose-50 border-rose-200'
                              : 'bg-slate-50/90 border-slate-100'
                          }`}
                        >
                          <p className={`text-[10px] font-black uppercase ${passeportDanger ? 'text-rose-500' : 'text-slate-400'}`}>
                            Expiration
                          </p>
                          <p className={`text-sm font-black tabular-nums mt-1 ${passeportDanger ? 'text-rose-600' : 'text-slate-900'}`}>
                            {p.date_expiration ? new Date(p.date_expiration).toLocaleDateString('fr-FR') : '--'}
                          </p>
                          {passeportDanger && (
                            <p className="text-[10px] font-bold text-rose-600 mt-0.5">&lt; 6 mois restants</p>
                          )}
                        </div>
                      </div>

                      {/* Aperçu direct du scan passeport s'il est joint */}
                      {scanUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              src: scanUrl,
                              title: `Passeport — ${p.prenom || ''} ${p.nom_complet || ''}`.trim(),
                              fileName: `${`${p.prenom || ''} ${p.nom_complet || ''}`.trim() || 'Pelerin'} - Passeport.jpg`,
                            })
                          }
                          className="w-full flex items-center gap-3.5 p-2.5 rounded-xl bg-slate-50/80 hover:bg-blue-50/60 border border-slate-200/70 hover:border-blue-200 transition text-left cursor-zoom-in group"
                        >
                          <div className="w-20 h-14 rounded-lg overflow-hidden border border-slate-200 bg-white shrink-0">
                            <img
                              src={scanUrl}
                              alt="Miniature scan passeport"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-black text-slate-800 group-hover:text-blue-700 transition">
                              Scan du passeport joint
                            </p>
                            <p className="text-[11px] font-medium text-slate-400 mt-0.5">
                              Cliquer pour ouvrir en plein écran et zoomer
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 group-hover:text-blue-700 group-hover:border-blue-200 shrink-0">
                            Agrandir
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Formalités Santé & Formation (liste d'interrupteurs style mobile) */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="px-5 pt-4 pb-2.5 border-b border-slate-100">
                        <h2 className="text-sm font-black text-slate-900">Santé & Formation</h2>
                      </div>
                      <div className="divide-y divide-slate-100">
                        <div
                          onClick={() => handleChange('vacciné', !p.vacciné)}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <Syringe size={17} strokeWidth={1.65} className="text-emerald-600 shrink-0" />
                            <span className="text-sm font-bold text-slate-800">Carnet de Vaccination</span>
                          </div>
                          <ToggleSwitch checked={!!p.vacciné} activeColor="bg-emerald-500" />
                        </div>

                        <div
                          onClick={() => handleChange('visite_medicale', !p.visite_medicale)}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <UserCheck size={17} strokeWidth={1.65} className="text-emerald-600 shrink-0" />
                            <span className="text-sm font-bold text-slate-800">Certificat Visite Médicale</span>
                          </div>
                          <ToggleSwitch checked={!!p.visite_medicale} activeColor="bg-emerald-500" />
                        </div>

                        <div
                          onClick={() => handleChange('formation_suivie', !p.formation_suivie)}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <BookOpen size={17} strokeWidth={1.65} className="text-blue-600 shrink-0" />
                            <span className="text-sm font-bold text-slate-800">Formation aux rituels suivie</span>
                          </div>
                          <ToggleSwitch checked={!!p.formation_suivie} activeColor="bg-blue-600" />
                        </div>
                      </div>

                      <div className="px-5 py-4 bg-slate-50/60 border-t border-slate-100 grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">
                            Date formation
                          </label>
                          <input
                            type="date"
                            value={p.date_formation || ''}
                            onChange={(e) => handleChange('date_formation', e.target.value)}
                            className="w-full h-10 px-3 bg-white rounded-xl font-semibold text-xs border border-slate-200 outline-none focus:border-blue-600 transition"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black uppercase text-slate-400 block mb-1">
                            Groupe / Convoi
                          </label>
                          <input
                            type="text"
                            placeholder="Ex: Convoi A"
                            value={p.groupe_formation || ''}
                            onChange={(e) => handleChange('groupe_formation', e.target.value)}
                            className="w-full h-10 px-3 bg-white rounded-xl font-semibold text-xs border border-slate-200 outline-none focus:border-blue-600 transition"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Groupe Familial & Lien Mahram (#9) */}
                    <FamilyMahramCard
                      pelerin={p}
                      allPelerins={siblingPelerins ?? []}
                      onNotesUpdated={(nextNotes) => {
                        setPelerin((prev: any) => (prev ? { ...prev, notes: nextNotes } : prev))
                      }}
                    />

                    {/* Notes & Consignes + Dictée vocale */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-black text-slate-900">Notes & Consignes</h2>
                        <VoiceMicButton
                          onTranscript={(spoken) => {
                            const clean = stripFamilyMeta(p.notes)
                            const nextPlain = clean ? `${clean} ${spoken}` : spoken
                            handleChange('notes', mergeFamilyMetaIntoNotes(nextPlain, parseFamilyMeta(p.notes)))
                          }}
                          className="w-8 h-8 rounded-full"
                          size={14}
                          ariaLabel="Dicter une note"
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={stripFamilyMeta(p.notes)}
                        onChange={(e) =>
                          handleChange('notes', mergeFamilyMetaIntoNotes(e.target.value, parseFamilyMeta(p.notes)))
                        }
                        placeholder="Régime alimentaire, demandes particulières, observations médicales…"
                        className="w-full p-3.5 bg-slate-50 rounded-xl font-medium text-sm border border-slate-200 focus:bg-white focus:border-blue-600 outline-none transition resize-none"
                      />
                    </div>
                  </div>
                )}

                {/* ONGLET 2 : PAIEMENTS */}
                {mobileTab === 'paiements' && (
                  <div className="space-y-5">
                    {/* Nouveau versement + raccourcis montants */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h2 className="text-sm font-black text-slate-900">
                          Nouveau versement ({deviseSymbol})
                        </h2>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {pcQuickPresets.map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                setPaymentForm({
                                  ...paymentForm,
                                  amount: formatAmountInput(String(Math.round(preset.value))),
                                })
                              }
                              className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 text-[11px] font-bold transition cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <form onSubmit={handleRecordPayment} className="grid grid-cols-12 gap-3 items-end">
                        <div className="col-span-5">
                          <label className="text-[10.5px] font-black uppercase text-slate-400 block mb-1.5">
                            Montant ({deviseSymbol})
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={paymentForm.amount}
                            onChange={(e) => setPaymentForm({ ...paymentForm, amount: formatAmountInput(e.target.value) })}
                            placeholder={pelerinDevise === 'FCFA' ? 'Ex : 500 000' : 'Ex : 1 500'}
                            className="w-full h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-black text-slate-900 tabular-nums outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                        </div>

                        <div className="col-span-3">
                          <label className="text-[10.5px] font-black uppercase text-slate-400 block mb-1.5">
                            Mode
                          </label>
                          <select
                            value={paymentForm.paymentMode}
                            onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })}
                            className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold outline-none focus:bg-white focus:border-blue-600 transition"
                          >
                            <option value="ESPECES">Espèces</option>
                            <option value="VIREMENT">Virement</option>
                            <option value="CARTE">Carte</option>
                            <option value="AUTRE">Autre</option>
                          </select>
                        </div>

                        <div className="col-span-4">
                          <label className="text-[10.5px] font-black uppercase text-slate-400 block mb-1.5">
                            Date
                          </label>
                          <input
                            type="date"
                            value={paymentForm.paymentDate}
                            onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                            className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                        </div>

                        <div className="col-span-12 flex justify-end pt-1">
                          <button
                            type="submit"
                            disabled={savingPayment}
                            className="h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
                          >
                            {savingPayment ? <Loader2 size={15} className="animate-spin" /> : 'Enregistrer le paiement'}
                          </button>
                        </div>
                      </form>
                    </div>

                    {/* Historique des versements + Reçu individuel + Reçu total */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                      <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                        <h2 className="text-sm font-black text-slate-900">
                          Historique des versements ({payments.length + (initialDeposit > 0 ? 1 : 0)})
                        </h2>
                        {(payments.length > 0 || initialDeposit > 0) && (
                          <button
                            type="button"
                            onClick={handleGenerateTotalReceipt}
                            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-[11px] font-bold transition cursor-pointer"
                          >
                            <Receipt size={13} />
                            <span>Reçu total</span>
                          </button>
                        )}
                      </div>

                      {payments.length === 0 && initialDeposit <= 0 ? (
                        <p className="text-xs text-slate-400 font-medium text-center py-10">
                          Aucun versement enregistré pour le moment.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {payments.map((item) => {
                            const roleLabel = formatProfileRoleLabel(item.recorded_by_role)
                            return (
                              <div key={item.id} className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2.5 flex-wrap">
                                    <p className="text-sm font-black text-slate-900 tabular-nums">
                                      {formatHajjMoney(Number(item.amount || 0), pelerinDevise)}
                                    </p>
                                    <span className="text-[11px] font-semibold text-slate-400">
                                      {item.payment_mode} • {item.payment_date || '-'}
                                    </span>
                                  </div>
                                  {item.recorded_by_name && (
                                    <p className="text-[11px] text-slate-500 font-medium mt-1 flex items-center gap-1.5 flex-wrap">
                                      <span>
                                        Par <strong className="text-slate-800">{item.recorded_by_name}</strong>
                                      </span>
                                      {roleLabel && (
                                        <span
                                          className={`px-1.5 py-0.5 rounded border text-[9px] font-black uppercase ${getProfileRoleBadgeClass(
                                            item.recorded_by_role,
                                          )}`}
                                        >
                                          {roleLabel}
                                        </span>
                                      )}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleGenerateSingleReceipt(item)}
                                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-[11px] font-bold transition cursor-pointer shrink-0"
                                >
                                  <Receipt size={12} />
                                  <span>Reçu</span>
                                </button>
                              </div>
                            )
                          })}

                          {initialDeposit > 0 && (
                            <div className="px-5 py-3.5 bg-blue-50/30 flex items-center justify-between gap-4">
                              <div className="min-w-0">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <p className="text-sm font-black text-slate-900 tabular-nums">
                                    {formatHajjMoney(initialDeposit, pelerinDevise)}
                                  </p>
                                  <span className="text-[11px] font-semibold text-slate-500">
                                    Acompte à l'inscription •{' '}
                                    {p.date_inscription ? new Date(p.date_inscription).toLocaleDateString('fr-FR') : '-'}
                                  </span>
                                </div>
                                {p.created_by_name && (
                                  <p className="text-[11px] text-slate-500 font-medium mt-1">
                                    Par <strong className="text-slate-800">{p.created_by_name}</strong>
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  handleGenerateSingleReceipt({
                                    id: 'INITIAL',
                                    amount: initialDeposit,
                                    payment_mode: 'Acompte initial',
                                    payment_date: p.date_inscription || '',
                                    recorded_by_name: p.created_by_name || null,
                                    recorded_by_role: p.created_by_role || null,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 text-[11px] font-bold transition cursor-pointer shrink-0"
                              >
                                <Receipt size={12} />
                                <span>Reçu</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ONGLET 3 : VOYAGE & HÔTELS */}
                {mobileTab === 'voyage' && (
                  <div className="space-y-5">
                    {/* Hôtels & Chambres */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                          <Hotel size={15} className="text-slate-500" />
                          <span>Hôtels & Chambres (KSA)</span>
                        </h2>
                        {(p.chambre_mecque_id || p.chambre_medine_id) && (
                          <span className="text-[10.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200/70 px-2.5 py-0.5 rounded-full">
                            Auto-attribué par la répartition
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3.5">
                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[10.5px] font-black uppercase text-slate-400">
                              Hôtel La Mecque
                            </label>
                            {p.chambre_mecque_num && (
                              <span className="text-[10px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                                Chambre {p.chambre_mecque_num}
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            placeholder="Nom Hôtel La Mecque"
                            value={p.hotel_mecque || ''}
                            onChange={(e) => handleChange('hotel_mecque', e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50 rounded-xl font-semibold text-sm border border-slate-200 outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[10.5px] font-black uppercase text-slate-400">
                              Hôtel Médine
                            </label>
                            {p.chambre_medine_num && (
                              <span className="text-[10px] font-black bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                                Chambre {p.chambre_medine_num}
                              </span>
                            )}
                          </div>
                          <input
                            type="text"
                            placeholder="Nom Hôtel Médine"
                            value={p.hotel_medine || ''}
                            onChange={(e) => handleChange('hotel_medine', e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50 rounded-xl font-semibold text-sm border border-slate-200 outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3.5 items-end pt-1">
                        <div>
                          <label className="text-[10.5px] font-black uppercase text-slate-400 block mb-1.5">
                            Guide / Encadreur
                          </label>
                          <input
                            type="text"
                            placeholder="Nom du Guide assigné"
                            value={p.groupe_encadrement || ''}
                            onChange={(e) => handleChange('groupe_encadrement', e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50 rounded-xl font-semibold text-sm border border-slate-200 outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                        </div>

                        <div
                          onClick={() => handleChange('hotel_statut', !p.hotel_statut)}
                          className="h-11 px-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 rounded-xl flex items-center justify-between cursor-pointer transition"
                        >
                          <span className="text-xs font-bold text-slate-700">Chambres validées</span>
                          <ToggleSwitch checked={!!p.hotel_statut} activeColor="bg-blue-600" />
                        </div>
                      </div>
                    </div>

                    {/* Plan de Vol & Visa (fond blanc sobre, zéro dégradé cyan) */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                          <Plane size={15} className="text-slate-500" />
                          <span>Plan de Vol & Visa</span>
                        </h2>
                        {joursAvantDepart !== null && joursAvantDepart > 0 && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200/70 px-2.5 py-1 rounded-full tabular-nums">
                            <Clock size={12} />
                            J-{joursAvantDepart} avant le départ
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3.5">
                        <div>
                          <label className="text-[10.5px] font-black uppercase text-slate-400 block mb-1.5">
                            Vol Aller
                          </label>
                          <input
                            type="datetime-local"
                            value={p.date_depart ? p.date_depart.slice(0, 16) : ''}
                            onChange={(e) => handleChange('date_depart', e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50 rounded-xl font-semibold text-xs border border-slate-200 outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                        </div>

                        <div>
                          <label className="text-[10.5px] font-black uppercase text-slate-400 block mb-1.5">
                            Vol Retour
                          </label>
                          <input
                            type="datetime-local"
                            value={p.date_retour ? p.date_retour.slice(0, 16) : ''}
                            onChange={(e) => handleChange('date_retour', e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50 rounded-xl font-semibold text-xs border border-slate-200 outline-none focus:bg-white focus:border-blue-600 transition"
                          />
                        </div>
                      </div>

                      <div
                        onClick={() => handleChange('visa_obtenu', !p.visa_obtenu)}
                        className="px-4 py-3.5 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 rounded-xl flex items-center justify-between cursor-pointer transition"
                      >
                        <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
                          <ShieldCheck size={16} className="text-blue-600" />
                          <span>Visa Hajj obtenu</span>
                        </span>
                        <ToggleSwitch checked={!!p.visa_obtenu} activeColor="bg-blue-600" />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Barre flottante discrète dès qu'une modification n'est pas encore enregistrée (+ Ctrl+S) */}
            {hasUnsavedChanges && (
              <div className="fixed bottom-6 left-1/2 -translate-x-1/2 lg:left-[calc(50%+128px)] z-40 flex items-center gap-3 bg-slate-900 text-white pl-4 pr-2.5 py-2 rounded-2xl shadow-2xl border border-white/10 animate-in slide-in-from-bottom duration-150">
                <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                <span className="text-xs font-bold">Modifications non enregistrées</span>
                <button
                  type="button"
                  onClick={handleResetUnsaved}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition cursor-pointer"
                >
                  <RotateCcw size={12} /> Annuler
                </button>
                <button
                  type="button"
                  onClick={saveAdvancedData}
                  disabled={updating}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-black transition cursor-pointer disabled:opacity-50"
                >
                  {updating ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                  <span>Enregistrer</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">Ctrl S</kbd>
                </button>
              </div>
            )}
          </div>
        )
      })()}

      {/* 📄 4. MODAL D'EXPORT PDF DU DOSSIER COMPLET (Bottom Sheet mobile / Modale PC) */}
      {showReceiptModal && lastReceipt && (
        <div
          onClick={() => setShowReceiptModal(false)}
          className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-[2rem] md:rounded-[1.5rem] border border-slate-200 w-full md:max-w-xl overflow-hidden shadow-2xl md:my-auto max-h-[94dvh] md:max-h-[95vh] flex flex-col animate-in slide-in-from-bottom md:zoom-in-95 duration-200"
          >
            <div className="px-4 pt-3 pb-3 md:py-3 border-b border-slate-100 bg-slate-50 shrink-0">
              <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-2.5 md:hidden" />
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-black text-slate-900 text-xs uppercase tracking-wider">
                    {lastReceipt.kind === 'total' ? 'Reçu récapitulatif des paiements' : 'Reçu de paiement'}
                  </h3>
                  <p className="text-[10px] text-slate-400">Réf: {lastReceipt.ref}</p>
                </div>
                <button onClick={() => setShowReceiptModal(false)} className="w-8 h-8 rounded-full md:rounded-lg bg-slate-200/70 md:bg-transparent flex items-center justify-center text-slate-500 hover:text-slate-600 cursor-pointer">
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="p-3 bg-slate-50/60 overflow-y-auto flex-1">
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <iframe srcDoc={buildPelerinRecuHTML()} title="Aperçu du reçu" className="w-full border-none" style={{ minHeight: '420px', height: '520px', display: 'block' }} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3 border-t border-slate-100 bg-white shrink-0">
              <button
                type="button"
                onClick={() =>
                  void exportReceiptPng(
                    {
                      agencyName: agenceInfo.nom_agence || 'Agence Hajj',
                      agencyLogoUrl: agenceInfo.logo_url,
                      agencyPhone: agenceInfo.telephone_agence,
                      agencyAddress: agenceInfo.adresse_agence,
                      pelerinName: `${p.prenom || ''} ${p.nom_complet || ''}`.trim(),
                      numPasseport: p.num_passeport,
                      amountLabel: formatHajjMoney(lastReceipt.amount, pelerinDevise),
                      totalPaidLabel: formatHajjMoney(lastReceipt.total, pelerinDevise),
                      remainingLabel: formatHajjMoney(lastReceipt.remaining, pelerinDevise),
                      paymentMode: lastReceipt.mode,
                      dateLabel: lastReceipt.date,
                      reference: lastReceipt.ref,
                      isTotalReceipt: lastReceipt.kind === 'total',
                      authenticitySeal: lastReceipt.seal,
                      qrDataUrl: lastReceipt.qrDataUrl,
                    },
                    'share'
                  )
                }
                className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs h-11 rounded-2xl md:rounded-xl cursor-pointer active:scale-[0.98] transition"
              >
                <ImageIcon size={15} /> Image WhatsApp
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportReceiptPng(
                    {
                      agencyName: agenceInfo.nom_agence || 'Agence Hajj',
                      agencyLogoUrl: agenceInfo.logo_url,
                      agencyPhone: agenceInfo.telephone_agence,
                      agencyAddress: agenceInfo.adresse_agence,
                      pelerinName: `${p.prenom || ''} ${p.nom_complet || ''}`.trim(),
                      numPasseport: p.num_passeport,
                      amountLabel: formatHajjMoney(lastReceipt.amount, pelerinDevise),
                      totalPaidLabel: formatHajjMoney(lastReceipt.total, pelerinDevise),
                      remainingLabel: formatHajjMoney(lastReceipt.remaining, pelerinDevise),
                      paymentMode: lastReceipt.mode,
                      dateLabel: lastReceipt.date,
                      reference: lastReceipt.ref,
                      isTotalReceipt: lastReceipt.kind === 'total',
                      authenticitySeal: lastReceipt.seal,
                      qrDataUrl: lastReceipt.qrDataUrl,
                    },
                    'save'
                  )
                }
                className="flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs h-11 rounded-2xl md:rounded-xl cursor-pointer active:scale-[0.98] transition"
              >
                <Download size={15} /> Enregistrer PNG
              </button>
              <button onClick={handleShareReceiptWhatsApp} className="flex items-center justify-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-xs h-10 rounded-xl cursor-pointer">
                <MessageCircle size={14} /> Texte WhatsApp
              </button>
              <button onClick={handlePrintReceipt} className="flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs h-10 rounded-xl cursor-pointer">
                <Printer size={14} /> Imprimer
              </button>
            </div>
            <div className="px-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-3 bg-white shrink-0">
              <button
                onClick={() => setShowReceiptModal(false)}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs h-11 md:h-auto md:py-3 rounded-2xl md:rounded-xl cursor-pointer"
              >
                Terminer
              </button>
            </div>
          </div>
        </div>
      )}

      {showPdfExportModal && (
        <div
          onClick={() => setShowPdfExportModal(false)}
          className="fixed inset-0 z-[9999] md:z-50 flex items-end md:items-center justify-center p-0 md:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-[2rem] md:rounded-[2rem] shadow-2xl border border-slate-100 md:max-w-md w-full overflow-hidden px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-6 space-y-4 animate-in slide-in-from-bottom md:zoom-in-95 duration-200"
          >
            <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto md:hidden" />

            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Download className="text-emerald-600" size={20} />
                <h3 className="font-black text-slate-800 text-sm uppercase">Exportation Fiche Pèlerin (PDF)</h3>
              </div>
              <button onClick={() => setShowPdfExportModal(false)} className="w-9 h-9 md:w-auto md:h-auto rounded-full md:rounded-none bg-slate-100 md:bg-transparent flex items-center justify-center text-slate-500 md:text-slate-400 hover:text-slate-600 cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-slate-500 font-medium leading-relaxed">
              Vous allez générer un document officiel complet au format A4 pour <strong>{`${p.prenom || ''} ${p.nom_complet || ''}`.trim()}</strong>.
            </p>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-slate-800">Inclure les détails financiers</p>
                  <p className="text-[10px] text-slate-400">Prix du package, versements et reste à payer</p>
                </div>
                <input
                  type="checkbox"
                  checked={pdfIncludeFinances}
                  onChange={(e) => setPdfIncludeFinances(e.target.checked)}
                  className="w-5 h-5 md:w-4 md:h-4 text-blue-600 rounded cursor-pointer"
                />
              </label>
            </div>

            <div className="space-y-2.5 pt-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => exporterFichePelerinPDF('save')}
                  className="h-11 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-2xl md:rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md active:scale-[0.98] transition"
                >
                  <Download size={14} /> Enregistrer PDF
                </button>
                <button
                  type="button"
                  onClick={() => exporterFichePelerinPDF('share')}
                  className="h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-2xl md:rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-md active:scale-[0.98] transition"
                >
                  <Share2 size={14} /> Partager PDF
                </button>
              </div>

              {/* Carte Digitale Pèlerin avec QR Code */}
              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <QrCode size={12} className="text-blue-600" />
                  Carte digitale pèlerin (Badge QR PNG)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void exportPelerinBadgeCard(
                        {
                          agencyName: agenceInfo.nom_agence || 'Agence Hajj',
                          agencyLogoUrl: agenceInfo.logo_url,
                          agencyPhone: agenceInfo.telephone_agence,
                          pelerinName: `${p.prenom || ''} ${p.nom_complet || ''}`.trim(),
                          numPasseport: p.num_passeport,
                          reference: p.reference,
                          campagne: p.campagne,
                          photoUrl: p.photo_url ? getPassportPublicUrl(p.photo_url) : null,
                          hotelMecque: p.hotel_mecque,
                          hotelMedine: p.hotel_medine,
                          pelerinPhone: p.telephone_pelerin,
                        },
                        'save'
                      )
                    }
                    className="h-10 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition"
                  >
                    <QrCode size={14} /> Enregistrer Carte
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void exportPelerinBadgeCard(
                        {
                          agencyName: agenceInfo.nom_agence || 'Agence Hajj',
                          agencyLogoUrl: agenceInfo.logo_url,
                          agencyPhone: agenceInfo.telephone_agence,
                          pelerinName: `${p.prenom || ''} ${p.nom_complet || ''}`.trim(),
                          numPasseport: p.num_passeport,
                          reference: p.reference,
                          campagne: p.campagne,
                          photoUrl: p.photo_url ? getPassportPublicUrl(p.photo_url) : null,
                          hotelMecque: p.hotel_mecque,
                          hotelMedine: p.hotel_medine,
                          pelerinPhone: p.telephone_pelerin,
                        },
                        'share'
                      )
                    }
                    className="h-10 bg-indigo-50 text-indigo-700 border border-indigo-200 font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition"
                  >
                    <Share2 size={14} /> Partager Carte
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPdfExportModal(false)}
                className="w-full h-10 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-2xl md:rounded-xl cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL POUR VOIR LE SCAN DU PASSEPORT (Bottom Sheet mobile / Modale PC) */}
      {showScanModal && (
        <div
          onClick={() => setShowScanModal(false)}
          className="fixed inset-0 z-[9999] md:z-50 flex items-end md:items-center justify-center p-0 md:p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-[2rem] md:rounded-[2rem] shadow-2xl border border-slate-100 md:max-w-2xl w-full max-h-[92dvh] md:max-h-[90vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom md:zoom-in-95 duration-200"
          >
            <div className="px-5 pt-3 pb-4 md:p-6 border-b border-slate-100 bg-slate-50 shrink-0">
              <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3 md:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-black text-slate-800 text-base md:text-lg uppercase tracking-wide flex items-center gap-2">
                    <FileCheck className="text-indigo-600 shrink-0" size={20} /> <span className="truncate">Scan de Document</span>
                  </h3>
                  <p className="text-xs font-bold text-slate-400 uppercase mt-0.5 truncate">{p.prenom} {p.nom_complet} — Réf {p.reference || 'Non spécifiée'}</p>
                </div>
                <button 
                  onClick={() => setShowScanModal(false)}
                  className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-100 font-bold cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="p-5 md:p-6 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-slate-50 min-h-[300px] md:min-h-[350px]">
              {scanUrl ? (
                <div className="w-full h-full flex flex-col items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      hapticTap()
                      setLightboxImage({
                        src: scanUrl,
                        title: `Passeport — ${p.prenom} ${p.nom_complet}`,
                        fileName: `${`${p.prenom || ''} ${p.nom_complet || ''}`.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || 'Pelerin'} - Passeport.jpg`,
                      })
                    }}
                    className="relative group border border-slate-200 rounded-2xl overflow-hidden shadow-inner max-h-[50vh] w-full flex items-center justify-center bg-white p-2 cursor-zoom-in"
                  >
                    <img 
                      src={scanUrl} 
                      alt={`Scan Passeport - ${p.nom_complet}`} 
                      className="max-h-[45vh] w-auto max-w-full rounded-lg object-contain"
                    />
                    <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-slate-900/80 text-white text-[10px] font-black backdrop-blur-xs">
                      Plein écran / Zoom
                    </span>
                  </button>
                  <div className="flex gap-2 flex-wrap justify-center">
                    <a
                      href={scanUrl ?? undefined}
                      download={`${`${p.prenom || ''} ${p.nom_complet || ''}`.replace(/_/g, ' ').replace(/\s+/g, ' ').trim() || 'Pelerin'}.jpg`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-4 py-2.5 md:py-2 rounded-xl text-xs font-black uppercase hover:bg-indigo-100 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      ⬇ Télécharger
                    </a>
                    <button 
                      onClick={() => { handleChange('document_url', ''); }}
                      className="bg-red-50 text-red-600 border border-red-100 px-4 py-2.5 md:py-2 rounded-xl text-xs font-black uppercase hover:bg-red-100 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      ✕ Supprimer le scan
                    </button>
                  </div>
                </div>
              ) : (
                <div className="w-full max-w-md bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col items-center text-center space-y-4">
                  <div className="w-20 h-28 bg-indigo-900 rounded-xl relative shadow-md p-3 flex flex-col justify-between overflow-hidden text-yellow-400">
                    <div className="border border-yellow-400/30 rounded p-1 text-center">
                      <p className="text-[6px] uppercase font-black">PASSPORT</p>
                    </div>
                    <Globe size={24} className="mx-auto text-yellow-400 opacity-80" />
                    <div className="w-10 h-1 bg-yellow-400/60 rounded mx-auto"></div>
                  </div>
                  <div>
                    <h4 className="font-black text-slate-800 text-sm uppercase">Aucun scan enregistré</h4>
                    <p className="text-xs text-slate-400 font-bold mt-0.5">Téléversez le passeport ci-dessous.</p>
                  </div>
                  <label className="w-full border-2 border-dashed border-indigo-200 hover:border-indigo-400 bg-indigo-50/20 rounded-2xl p-5 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all">
                    <FileCheck className="text-indigo-500" size={22} />
                    <span className="text-xs font-black text-indigo-700 uppercase">Téléverser un document</span>
                    <input 
                      type="file" 
                      accept="image/*, application/pdf" 
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const uploaded = await uploadPassportFile(file)
                          handleChange('document_url', uploaded.path)
                          nativeToast('Document mis à jour', 'success')
                        } catch (error) {
                          console.error(error)
                          nativeToast('Échec de l’upload du document', 'error')
                        }
                      }}
                      className="hidden" 
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="px-5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5 md:gap-3 shrink-0">
              <button 
                onClick={() => setShowScanModal(false)}
                className="flex-1 md:flex-none bg-slate-200 hover:bg-slate-300 text-slate-700 h-12 md:h-auto md:px-5 md:py-2.5 rounded-2xl md:rounded-xl text-xs font-black uppercase cursor-pointer"
              >
                Fermer
              </button>
              <button 
                onClick={() => {
                  saveAdvancedData();
                  setShowScanModal(false);
                }}
                className="flex-1 md:flex-none bg-indigo-600 hover:bg-indigo-700 text-white h-12 md:h-auto md:px-5 md:py-2.5 rounded-2xl md:rounded-xl text-xs font-black uppercase cursor-pointer"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}
      <NativeImageLightbox
        open={Boolean(lightboxImage)}
        src={lightboxImage?.src ?? null}
        title={lightboxImage?.title}
        fileName={lightboxImage?.fileName}
        onClose={() => setLightboxImage(null)}
      />

      <WhatsAppTemplatesSheet
        open={waTemplatesOpen}
        onClose={() => setWaTemplatesOpen(false)}
        pelerin={p}
        agencyName={agenceInfo.nom_agence || 'Votre agence'}
      />

      <PilgrimTrackingShareModal
        open={trackingShareOpen}
        onClose={() => setTrackingShareOpen(false)}
        pelerinId={String(p.id)}
        pelerinName={`${p.prenom || ''} ${p.nom_complet || p.nom || ''}`.trim() || 'Pèlerin'}
        numPasseport={p.num_passeport}
        telephone={p.telephone_pelerin}
        agenceName={agenceInfo.nom_agence || 'Votre agence'}
      />
    </div>
  )
}