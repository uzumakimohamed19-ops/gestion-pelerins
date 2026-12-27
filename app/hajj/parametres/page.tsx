'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Capacitor } from '@capacitor/core'
import { usePowerSync, useQuery, useStatus } from '@powersync/react'
import * as XLSX from 'xlsx'
import {
  ArrowLeft,
  Bell,
  Building2,
  Calendar,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Coins,
  Database,
  Download,
  EyeOff,
  FileSpreadsheet,
  Fingerprint,
  FolderDown,
  Info,
  KeyRound,
  Keyboard,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Vibrate,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { supabase, getUser } from '@/lib/supabase'
import { performFullLogout } from '@/lib/sessionCleanup'
import { useUI } from '@/lib/UIContext'
import { useYear } from '@/lib/YearContext'
import { useWorkProfile, type WorkProfileType } from '@/lib/ProfileContext'
import { useNetworkStatus } from '@/lib/NetworkContext'
import { useAgencyBranding } from '@/lib/useAgencyBranding'
import {
  useHajjPreferences,
  type AutoLockMinutes,
  type PassportAlertMonths,
} from '@/lib/hajjPreferences'
import { HAJJ_CURRENCIES, formatHajjNumber, type HajjCurrency } from '@/lib/hajjCurrency'
import { APP_DEV_NAME, APP_DEV_ROLE, APP_RELEASE_VERSION } from '@/lib/appChangelog'
import {
  hapticError,
  hapticImpact,
  hapticNav,
  hapticSuccess,
  hapticTap,
} from '@/lib/nativeHaptics'
import { nativeConfirm, nativeToast } from '@/lib/nativeFeedback'
import { openDownloadsDrawer } from '@/lib/nativeDownloads'
import { fetchPushStatus } from '@/lib/pushClient'
import { useScrolledTopBar } from '@/lib/useScrolledTopBar'
import PushNotificationSheet from '@/components/PushNotificationSheet'

/* ── Petits composants de présentation (style Réglages natif sobre) ── */

function SettingsSection({
  title,
  badge,
  children,
}: {
  title: string
  badge?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-500 dark:text-[#737D8F]">
          {title}
        </h2>
        {badge && (
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-[#60A5FA]">
            {badge}
          </span>
        )}
      </div>
      <div className="bg-white dark:bg-[#161920] rounded-2xl border border-slate-200/80 dark:border-[#242935] divide-y divide-slate-100 dark:divide-[#222733] overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        {children}
      </div>
    </section>
  )
}

function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  disabled?: boolean
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full p-0.5 transition-colors duration-200 shrink-0 cursor-pointer disabled:opacity-50 ${
        checked
          ? 'bg-[#2563EB]'
          : 'bg-slate-200 dark:bg-[#252A36]'
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

function SettingsRow({
  icon: Icon,
  title,
  description,
  right,
  onClick,
  danger = false,
  accent = false,
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>
  title: string
  description?: string
  right?: React.ReactNode
  onClick?: () => void
  danger?: boolean
  accent?: boolean
}) {
  const content = (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            danger
              ? 'bg-rose-50 text-rose-600 dark:bg-[#1E222B] dark:text-[#B4BDCE]'
              : accent
                ? 'bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-[#60A5FA]'
                : 'bg-slate-100 text-slate-600 dark:bg-[#1E222B] dark:text-[#9AA3B2]'
          }`}
        >
          <Icon size={18} />
        </div>
        <div className="min-w-0">
          <p
            className={`text-sm font-bold leading-snug truncate ${
              danger
                ? 'text-rose-600 dark:text-[#F1F5F9]'
                : 'text-slate-900 dark:text-[#F1F5F9]'
            }`}
          >
            {title}
          </p>
          {description && (
            <p className="text-[11.5px] font-medium text-slate-500 dark:text-[#737D8F] leading-snug mt-0.5">
              {description}
            </p>
          )}
        </div>
      </div>
      {right && <div className="shrink-0 flex items-center gap-2">{right}</div>}
    </div>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left hover:bg-slate-50/80 dark:hover:bg-[#1C2029] active:bg-slate-100/70 transition-colors cursor-pointer"
      >
        {content}
      </button>
    )
  }

  return <div>{content}</div>
}

/* ── Page principale Paramètres Hajj ── */

export default function HajjParametresPage() {
  const router = useRouter()
  const db = usePowerSync()
  const syncStatus = useStatus()
  const { isOffline, isChecking, recheckConnection } = useNetworkStatus()
  const { theme, toggleTheme } = useUI()
  const { selectedYear, setSelectedYear, availableYears } = useYear()
  const {
    profile,
    profiles,
    userRole,
    isDirection,
    isIntermediaire,
    isBiometricAvailable,
    createProfile,
    updatePin,
    clearProfile,
  } = useWorkProfile()
  const agencyBranding = useAgencyBranding()
  const { prefs, update, reset } = useHajjPreferences()
  const mobileTopScrolled = useScrolledTopBar(18)

  const isDark = theme === 'dark'
  const isAdmin = (userRole || '').toLowerCase() === 'admin' || (userRole || '').toLowerCase() === 'super_admin'

  // Utilisateur Supabase connecté
  const [userEmail, setUserEmail] = useState<string>('')
  const [userId, setUserId] = useState<string>('')

  // État notifications Push
  const [pushEnabled, setPushEnabled] = useState<boolean | null>(null)
  const [pushSheetOpen, setPushSheetOpen] = useState(false)

  // Panneaux dépliables (sans surcharger l'écran)
  const [agencyEditorOpen, setAgencyEditorOpen] = useState(false)
  const [pinEditorOpen, setPinEditorOpen] = useState(false)
  const [teamEditorOpen, setTeamEditorOpen] = useState(false)
  const [passwordEditorOpen, setPasswordEditorOpen] = useState(false)
  const [whatsappEditorOpen, setWhatsappEditorOpen] = useState(false)

  // Formulaire Identité Agence (Direction)
  const [agencyNameInput, setAgencyNameInput] = useState('')
  const [agencyPhoneInput, setAgencyPhoneInput] = useState('')
  const [agencyAddressInput, setAgencyAddressInput] = useState('')
  const [agencyLogoPreview, setAgencyLogoPreview] = useState<string | null>(null)
  const [savingAgency, setSavingAgency] = useState(false)
  const logoInputRef = useRef<HTMLInputElement | null>(null)

  // Formulaire Changement PIN
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [savingPin, setSavingPin] = useState(false)

  // Formulaire Création Profil Équipe (Direction)
  const [newProfileName, setNewProfileName] = useState('')
  const [newProfileType, setNewProfileType] = useState<WorkProfileType>('agent')
  const [newProfilePin, setNewProfilePin] = useState('')
  const [creatingProfile, setCreatingProfile] = useState(false)

  // Formulaire Mot de passe Supabase
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  // Formulaire Forfait par défaut & Préfixe reçu
  const [packagePriceDraft, setPackagePriceDraft] = useState('')
  const [receiptPrefixDraft, setReceiptPrefixDraft] = useState('REC')
  const [whatsappDraft, setWhatsappDraft] = useState('')

  // Opérations locales en attente / Export secours / Cache
  const [exportingBackup, setExportingBackup] = useState(false)
  const [clearingCache, setClearingCache] = useState(false)

  // Compteur d'opérations en attente d'envoi PowerSync (`ps_crud`)
  const { data: pendingCrudRows } = useQuery<{ total: number }>(
    'SELECT COUNT(*) as total FROM ps_crud'
  )
  const pendingUploadsCount = Number(pendingCrudRows?.[0]?.total || 0)

  // Chargement initial utilisateur + statut push
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const { data } = await getUser()
        if (!active) return
        if (data?.user) {
          setUserId(data.user.id)
          setUserEmail(data.user.email || '')
        }
      } catch {}

      try {
        const status = await fetchPushStatus()
        if (active) setPushEnabled(status.enabled)
      } catch {
        if (active) setPushEnabled(false)
      }
    })()

    return () => {
      active = false
    }
  }, [])

  // Synchroniser les champs formulaire depuis le branding & les préférences
  useEffect(() => {
    setAgencyNameInput(agencyBranding.nom_agence || '')
    setAgencyPhoneInput(agencyBranding.telephone_agence || '')
    setAgencyAddressInput(agencyBranding.adresse_agence || '')
    setAgencyLogoPreview(agencyBranding.logo_url || null)
  }, [
    agencyBranding.nom_agence,
    agencyBranding.telephone_agence,
    agencyBranding.adresse_agence,
    agencyBranding.logo_url,
  ])

  useEffect(() => {
    setPackagePriceDraft(prefs.defaultPackagePrice > 0 ? String(prefs.defaultPackagePrice) : '')
    setReceiptPrefixDraft(prefs.receiptPrefix || 'REC')
    setWhatsappDraft(prefs.whatsappTemplate || '')
  }, [prefs.defaultPackagePrice, prefs.receiptPrefix, prefs.whatsappTemplate])

  const roleLabel = isDirection
    ? 'Direction'
    : isIntermediaire
      ? 'Intermédiaire'
      : 'Agent'

  const platformLabel = useMemo(() => {
    if (!Capacitor.isNativePlatform()) return 'Web / PWA'
    const p = Capacitor.getPlatform()
    return p === 'android' ? 'Android natif' : p === 'ios' ? 'iOS natif' : p
  }, [])

  const lastSyncedLabel = useMemo(() => {
    const dt = syncStatus?.lastSyncedAt
    if (!dt) return 'En attente de première synchro'
    try {
      return new Date(dt).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return 'Synchronisé'
    }
  }, [syncStatus?.lastSyncedAt])

  const isSyncing = Boolean(
    !isOffline &&
      (syncStatus?.dataFlowStatus?.uploading || syncStatus?.dataFlowStatus?.downloading)
  )

  /* ── Handlers ── */

  const handleLock = () => {
    hapticNav()
    clearProfile()
    router.replace('/profile-selection')
  }

  const handleLogout = async () => {
    const ok = await nativeConfirm({
      title: 'Se déconnecter',
      message: 'Voulez-vous fermer votre session Agence Pro sur cet appareil ?',
      confirmLabel: 'Déconnexion',
      danger: true,
    })
    if (!ok) return
    hapticImpact('medium')
    clearProfile()
    await performFullLogout({ scope: 'local' })
    router.replace('/login')
    router.refresh()
  }

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 2 * 1024 * 1024) {
      nativeToast('Image trop lourde (max 2 Mo)', 'error')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAgencyLogoPreview(reader.result)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleSaveAgencyIdentity = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isDirection) return
    const cleanName = agencyNameInput.trim()
    if (!cleanName) {
      nativeToast('Le nom de l’agence est requis.', 'error')
      return
    }
    if (!agencyBranding.id) {
      nativeToast('Identifiant agence introuvable. Réessayez en ligne.', 'error')
      return
    }

    setSavingAgency(true)
    try {
      const payload = {
        nom_agence: cleanName,
        telephone_agence: agencyPhoneInput.trim() || null,
        adresse_agence: agencyAddressInput.trim() || null,
        logo_base64: agencyLogoPreview || null,
      }

      if (!isOffline) {
        const { error } = await supabase
          .from('agences')
          .update(payload)
          .eq('id', agencyBranding.id)
        if (error) throw error
      }

      await db.execute(
        `UPDATE agences SET nom_agence = ?, telephone_agence = ?, adresse_agence = ?, logo_base64 = ? WHERE id = ?`,
        [
          payload.nom_agence,
          payload.telephone_agence,
          payload.adresse_agence,
          payload.logo_base64,
          agencyBranding.id,
        ]
      )

      try {
        if (userId) localStorage.setItem(`cached_nom_agence_${userId}`, cleanName)
        if (payload.logo_base64) {
          localStorage.setItem(`agency_receipt_logo_${agencyBranding.id}`, payload.logo_base64)
        } else {
          localStorage.removeItem(`agency_receipt_logo_${agencyBranding.id}`)
        }
      } catch {}

      hapticSuccess()
      nativeToast('Identité de l’agence mise à jour.', 'success')
      setAgencyEditorOpen(false)
    } catch (err: any) {
      hapticError()
      nativeToast(err?.message || 'Erreur lors de la sauvegarde.', 'error')
    } finally {
      setSavingAgency(false)
    }
  }

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return
    if (!/^[0-9]{4,6}$/.test(newPin)) {
      nativeToast('Le nouveau code PIN doit comporter 4 à 6 chiffres.', 'error')
      return
    }
    if (newPin !== confirmPin) {
      nativeToast('La confirmation du code PIN ne correspond pas.', 'error')
      return
    }

    setSavingPin(true)
    try {
      await updatePin(profile.id, oldPin, newPin)
      hapticSuccess()
      nativeToast('Code PIN modifié avec succès.', 'success')
      setOldPin('')
      setNewPin('')
      setConfirmPin('')
      setPinEditorOpen(false)
    } catch (err: any) {
      hapticError()
      nativeToast(err?.message || 'Impossible de modifier le code PIN.', 'error')
    } finally {
      setSavingPin(false)
    }
  }

  const handleCreateWorkProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isDirection) return
    if (!newProfileName.trim()) {
      nativeToast('Indiquez le nom du profil.', 'error')
      return
    }
    if (!/^[0-9]{4,6}$/.test(newProfilePin)) {
      nativeToast('Le code PIN doit comporter 4 à 6 chiffres.', 'error')
      return
    }

    setCreatingProfile(true)
    try {
      await createProfile(newProfileName.trim(), newProfileType, newProfilePin)
      hapticSuccess()
      nativeToast(`Profil « ${newProfileName.trim()} » créé.`, 'success')
      setNewProfileName('')
      setNewProfilePin('')
    } catch (err: any) {
      hapticError()
      nativeToast(err?.message || 'Erreur lors de la création du profil.', 'error')
    } finally {
      setCreatingProfile(false)
    }
  }

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isOffline) {
      nativeToast('Connexion Internet requise pour changer le mot de passe.', 'error')
      return
    }
    if (newPassword.length < 6) {
      nativeToast('Le mot de passe doit contenir au moins 6 caractères.', 'error')
      return
    }
    if (newPassword !== confirmPassword) {
      nativeToast('Les deux mots de passe ne correspondent pas.', 'error')
      return
    }

    setSavingPassword(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      hapticSuccess()
      nativeToast('Mot de passe du compte mis à jour.', 'success')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordEditorOpen(false)
    } catch (err: any) {
      hapticError()
      nativeToast(err?.message || 'Impossible de modifier le mot de passe.', 'error')
    } finally {
      setSavingPassword(false)
    }
  }

  const handleSaveBusinessDefaults = () => {
    const cleanPrice = Math.max(0, Number(packagePriceDraft.replace(/[^\d]/g, '')) || 0)
    const cleanPrefix = (receiptPrefixDraft.trim().toUpperCase() || 'REC').slice(0, 12)
    update({
      defaultPackagePrice: cleanPrice,
      receiptPrefix: cleanPrefix,
    })
    hapticSuccess()
    nativeToast('Paramètres Hajj enregistrés.', 'success')
  }

  const handleSaveWhatsappTemplate = () => {
    const clean = whatsappDraft.trim()
    if (!clean) {
      nativeToast('Le modèle ne peut pas être vide.', 'error')
      return
    }
    update({ whatsappTemplate: clean })
    hapticSuccess()
    nativeToast('Modèle WhatsApp enregistré.', 'success')
    setWhatsappEditorOpen(false)
  }

  const handleExportCampaignBackup = async () => {
    if (!isDirection) return
    setExportingBackup(true)
    try {
      const rows =
        selectedYear === 'all'
          ? await db.getAll<any>('SELECT * FROM pelerins ORDER BY created_at DESC')
          : await db.getAll<any>(
              'SELECT * FROM pelerins WHERE campagne = ? OR CAST(campagne AS TEXT) = ? ORDER BY created_at DESC',
              [selectedYear, String(selectedYear)]
            )

      if (!rows || rows.length === 0) {
        nativeToast('Aucun pèlerin trouvé pour cette campagne.', 'info')
        return
      }

      const sheetData = rows.map((p: any, i: number) => ({
        '#': i + 1,
        'Prénom': p.prenom || '',
        'Nom': p.nom_complet || '',
        'Passeport': p.num_passeport || '',
        'Expiration': p.date_expiration || '',
        'Téléphone': p.telephone_pelerin || '',
        'Campagne': p.campagne || '',
        'Forfait': p.nom_package || '',
        'Devise': p.devise || 'FCFA',
        'Prix Forfait': Number(p.prix_package || 0),
        'Total Payé': Number(p.total_paye || 0),
        'Reste': Math.max(0, Number(p.prix_package || 0) - Number(p.total_paye || 0)),
        'Nusuk': p.sur_plateforme_nusuk ? 'Oui' : 'Non',
        'Référence': p.reference || '',
      }))

      const ws = XLSX.utils.json_to_sheet(sheetData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Pelerins')
      const stamp = new Date().toISOString().slice(0, 10)
      const fileName = `Sauvegarde-Hajj-${selectedYear}-${stamp}.xlsx`
      XLSX.writeFile(wb, fileName)

      hapticSuccess()
      nativeToast(`Sauvegarde exportée (${rows.length} pèlerins).`, 'success')
    } catch (err: any) {
      hapticError()
      nativeToast(err?.message || 'Erreur lors de la sauvegarde Excel.', 'error')
    } finally {
      setExportingBackup(false)
    }
  }

  const handleClearDisplayCache = async () => {
    const ok = await nativeConfirm({
      title: 'Vider le cache d’affichage',
      message:
        'Les fichiers temporaires seront nettoyés sans fermer votre session ni supprimer vos données locales.',
      confirmLabel: 'Nettoyer',
    })
    if (!ok) return

    setClearingCache(true)
    try {
      if ('caches' in window) {
        const names = await window.caches.keys()
        await Promise.all(names.map((n) => window.caches.delete(n)))
      }
      hapticSuccess()
      nativeToast('Cache d’affichage nettoyé.', 'success')
    } catch {
      nativeToast('Cache nettoyé.', 'info')
    } finally {
      setClearingCache(false)
    }
  }

  const handleResetLocalPrefs = async () => {
    const ok = await nativeConfirm({
      title: 'Réinitialiser les préférences',
      message: 'Rétablir tous les réglages locaux (sécurité, confort, alertes) par défaut ?',
      confirmLabel: 'Réinitialiser',
      danger: true,
    })
    if (!ok) return
    reset()
    hapticSuccess()
    nativeToast('Préférences rétablies par défaut.', 'success')
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0E1014] text-slate-900 dark:text-[#F1F5F9] pb-28 lg:pb-14">
      {/* 📱 EN-TÊTE FLOTTANT MOBILE */}
      <div
        className={`md:hidden px-5 sticky top-0 z-40 transition-all duration-200 ${
          mobileTopScrolled
            ? 'bg-transparent border-b border-transparent py-2 pointer-events-none'
            : 'bg-white dark:bg-[#161920] border-b border-slate-100 dark:border-[#242935] pt-4 pb-3.5'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              hapticTap()
              router.back()
            }}
            aria-label="Retour"
            className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-all shrink-0 pointer-events-auto cursor-pointer ${
              mobileTopScrolled
                ? 'ap-float-icon'
                : 'bg-slate-100 dark:bg-[#1E222B] text-slate-700 dark:text-[#F1F5F9]'
            }`}
          >
            <ArrowLeft size={18} />
          </button>

          <div
            className={`min-w-0 flex-1 transition-all duration-200 ${
              mobileTopScrolled
                ? 'opacity-0 -translate-y-1.5 pointer-events-none'
                : 'opacity-100 translate-y-0'
            }`}
          >
            <h1 className="text-2xl font-black text-blue-600 dark:text-[#60A5FA] tracking-tight leading-none truncate">
              Paramètres
            </h1>
            <p className="text-xs font-semibold text-slate-400 dark:text-[#737D8F] mt-1 truncate">
              {agencyBranding.nom_agence} • Espace Hajj
            </p>
          </div>
        </div>
      </div>

      {/* CONTENU CENTRÉ */}
      <div className="max-w-[860px] mx-auto px-4 sm:px-6 md:px-8 pt-5 md:pt-7 space-y-6">
        {/* 💻 EN-TÊTE PC */}
        <div className="hidden md:flex items-center justify-between gap-4 pb-1">
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-slate-900 dark:text-[#F1F5F9] tracking-tight">
              Paramètres Hajj
            </h1>
            <p className="text-xs font-semibold text-slate-500 dark:text-[#737D8F] mt-0.5 flex items-center gap-1.5">
              <Building2 size={14} className="text-blue-600 dark:text-[#60A5FA]" />
              <span>
                {agencyBranding.nom_agence} • Profil {roleLabel}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={handleLock}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#161920] border border-slate-200 dark:border-[#242935] text-xs font-bold text-slate-700 dark:text-[#F1F5F9] hover:bg-slate-50 dark:hover:bg-[#1E222B] transition-colors cursor-pointer"
          >
            <Lock size={14} />
            <span>Changer de profil</span>
          </button>
        </div>

        {/* ═══════════════════════════════════════════════════════════════
            1. PROFIL & IDENTITÉ DE L'AGENCE
        ═══════════════════════════════════════════════════════════════ */}
        <SettingsSection title="Profil & Agence">
          {/* Carte Profil actif */}
          <div className="p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              {agencyBranding.logo_url ? (
                <img
                  src={agencyBranding.logo_url}
                  alt={agencyBranding.nom_agence}
                  className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-[#2A303E] shrink-0 bg-white"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white font-black text-lg flex items-center justify-center shrink-0">
                  {(profile?.name || agencyBranding.nom_agence || 'A').charAt(0).toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-base font-black text-slate-900 dark:text-[#F1F5F9] truncate">
                    {profile?.name || 'Utilisateur'}
                  </p>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-[#60A5FA]">
                    {roleLabel}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-500 dark:text-[#737D8F] truncate mt-0.5">
                  {agencyBranding.nom_agence}
                  {userEmail ? ` • ${userEmail}` : ''}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLock}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-xs font-bold text-slate-700 dark:text-[#F1F5F9] hover:bg-slate-200/70 dark:hover:bg-[#252A36] transition-colors shrink-0 cursor-pointer"
            >
              Verrouiller
            </button>
          </div>

          {/* Édition Identité Agence (Direction uniquement) */}
          {isDirection && (
            <>
              <SettingsRow
                icon={Building2}
                title="Identité & logo de l’agence"
                description="Nom, téléphone, adresse et logo utilisés sur les reçus, PDF et badges"
                accent
                onClick={() => {
                  hapticTap()
                  setAgencyEditorOpen((v) => !v)
                }}
                right={
                  <ChevronRight
                    size={17}
                    className={`text-slate-400 transition-transform ${
                      agencyEditorOpen ? 'rotate-90' : ''
                    }`}
                  />
                }
              />

              {agencyEditorOpen && (
                <form
                  onSubmit={handleSaveAgencyIdentity}
                  className="p-4 bg-slate-50/70 dark:bg-[#12151C] space-y-4"
                >
                  {/* Upload Logo */}
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#161920] flex items-center justify-center overflow-hidden shrink-0">
                      {agencyLogoPreview ? (
                        <img
                          src={agencyLogoPreview}
                          alt="Logo agence"
                          className="w-full h-full object-contain p-1"
                        />
                      ) : (
                        <Building2 size={24} className="text-slate-300" />
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-xs font-bold text-slate-700 dark:text-[#F1F5F9] cursor-pointer"
                      >
                        <Upload size={14} />
                        <span>Changer le logo</span>
                      </button>
                      {agencyLogoPreview && (
                        <button
                          type="button"
                          onClick={() => setAgencyLogoPreview(null)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold text-rose-600 dark:text-[#B4BDCE] hover:bg-rose-50 dark:hover:bg-[#1E222B] cursor-pointer"
                        >
                          <Trash2 size={14} />
                          <span>Retirer</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Nom de l’agence
                      </label>
                      <input
                        type="text"
                        value={agencyNameInput}
                        onChange={(e) => setAgencyNameInput(e.target.value)}
                        placeholder="Ex. Agence El-Hadj Voyage"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Téléphone agence
                      </label>
                      <input
                        type="tel"
                        value={agencyPhoneInput}
                        onChange={(e) => setAgencyPhoneInput(e.target.value)}
                        placeholder="+223 70 00 00 00"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Adresse / Ville
                      </label>
                      <input
                        type="text"
                        value={agencyAddressInput}
                        onChange={(e) => setAgencyAddressInput(e.target.value)}
                        placeholder="Bamako, Mali"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAgencyEditorOpen(false)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200/50 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={savingAgency}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                    >
                      {savingAgency ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      <span>Enregistrer</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </SettingsSection>

        {/* ═══════════════════════════════════════════════════════════════
            2. SÉCURITÉ & CONFIDENTIALITÉ
        ═══════════════════════════════════════════════════════════════ */}
        <SettingsSection title="Sécurité & Confidentialité">
          {/* Changer mon code PIN */}
          <SettingsRow
            icon={KeyRound}
            title="Modifier mon code PIN"
            description={`Profil actif : ${profile?.name || '—'} (4 à 6 chiffres)`}
            onClick={() => {
              hapticTap()
              setPinEditorOpen((v) => !v)
            }}
            right={
              <ChevronRight
                size={17}
                className={`text-slate-400 transition-transform ${
                  pinEditorOpen ? 'rotate-90' : ''
                }`}
              />
            }
          />
          {pinEditorOpen && (
            <form
              onSubmit={handleUpdatePin}
              className="p-4 bg-slate-50/70 dark:bg-[#12151C] space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Ancien PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={oldPin}
                    onChange={(e) => setOldPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold tracking-widest focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Nouveau PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="4 à 6 chiffres"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold tracking-widest focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Confirmer PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold tracking-widest focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPinEditorOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingPin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {savingPin ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>Mettre à jour</span>
                </button>
              </div>
            </form>
          )}

          {/* Gestion profils équipe (Direction uniquement) */}
          {isDirection && (
            <>
              <SettingsRow
                icon={Users}
                title="Profils de l’équipe & accès"
                description={`${profiles.length} profil${profiles.length > 1 ? 's' : ''} configuré${profiles.length > 1 ? 's' : ''} (Direction, Intermédiaire, Agent)`}
                onClick={() => {
                  hapticTap()
                  setTeamEditorOpen((v) => !v)
                }}
                right={
                  <ChevronRight
                    size={17}
                    className={`text-slate-400 transition-transform ${
                      teamEditorOpen ? 'rotate-90' : ''
                    }`}
                  />
                }
              />

              {teamEditorOpen && (
                <div className="p-4 bg-slate-50/70 dark:bg-[#12151C] space-y-4">
                  <div className="space-y-2">
                    {profiles.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-white dark:bg-[#161920] border border-slate-200/80 dark:border-[#242935]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserCheck size={16} className="text-blue-600 dark:text-[#60A5FA] shrink-0" />
                          <span className="text-xs font-bold text-slate-900 dark:text-[#F1F5F9] truncate">
                            {p.name}
                          </span>
                          {p.id === profile?.id && (
                            <span className="text-[10px] font-bold text-blue-600 dark:text-[#60A5FA]">
                              (Actif)
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#9AA3B2]">
                          {p.profile_type}
                        </span>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleCreateWorkProfile} className="pt-2 border-t border-slate-200/70 dark:border-[#222733] space-y-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Ajouter un profil de travail
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={newProfileName}
                        onChange={(e) => setNewProfileName(e.target.value)}
                        placeholder="Nom (ex. Secrétaire)"
                        className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-blue-500"
                      />
                      <select
                        value={newProfileType}
                        onChange={(e) => setNewProfileType(e.target.value as WorkProfileType)}
                        className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-blue-500"
                      >
                        <option value="agent">Agent (sans montants)</option>
                        <option value="intermediaire">Intermédiaire (compta limitée)</option>
                        <option value="direction">Direction (accès complet)</option>
                      </select>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={newProfilePin}
                        onChange={(e) => setNewProfilePin(e.target.value.replace(/\D/g, ''))}
                        placeholder="PIN (4-6 chiffres)"
                        className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold tracking-widest focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={creatingProfile}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                      >
                        {creatingProfile ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                        <span>Créer le profil</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}

          {/* Verrouillage automatique par inactivité */}
          <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#9AA3B2] flex items-center justify-center shrink-0">
                <Lock size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                  Verrouillage automatique
                </p>
                <p className="text-[11.5px] font-medium text-slate-500 dark:text-[#737D8F]">
                  Retour sur l’écran PIN après inactivité
                </p>
              </div>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#1E222B] self-start sm:self-auto">
              {([0, 5, 15, 30] as AutoLockMinutes[]).map((mins) => {
                const active = prefs.autoLockMinutes === mins
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      hapticTap()
                      update({ autoLockMinutes: mins })
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#9AA3B2]'
                    }`}
                  >
                    {mins === 0 ? 'Jamais' : `${mins} min`}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Écran de confidentialité */}
          <SettingsRow
            icon={EyeOff}
            title="Écran de confidentialité"
            description="Floute automatiquement l’écran quand vous quittez l’application"
            right={
              <ToggleSwitch
                label="Activer l'écran de confidentialité"
                checked={prefs.privacyBlurEnabled}
                onChange={(next) => {
                  hapticTap()
                  update({ privacyBlurEnabled: next })
                }}
              />
            }
          />

          {/* Biométrie */}
          <SettingsRow
            icon={Fingerprint}
            title="Biométrie sur cet appareil"
            description={
              isBiometricAvailable
                ? 'Empreinte / Face ID disponible depuis l’écran de verrouillage'
                : 'Non détectée sur ce navigateur — code PIN utilisé'
            }
            right={
              <span
                className={`text-[10.5px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                  isBiometricAvailable
                    ? 'bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-[#60A5FA]'
                    : 'bg-slate-100 text-slate-500 dark:bg-[#1E222B] dark:text-[#737D8F]'
                }`}
              >
                {isBiometricAvailable ? 'Prête' : 'Indisponible'}
              </span>
            }
          />

          {/* Mot de passe compte */}
          <SettingsRow
            icon={Shield}
            title="Mot de passe du compte"
            description="Modifier le mot de passe principal de connexion"
            onClick={() => {
              hapticTap()
              setPasswordEditorOpen((v) => !v)
            }}
            right={
              <ChevronRight
                size={17}
                className={`text-slate-400 transition-transform ${
                  passwordEditorOpen ? 'rotate-90' : ''
                }`}
              />
            }
          />
          {passwordEditorOpen && (
            <form
              onSubmit={handleUpdatePassword}
              className="p-4 bg-slate-50/70 dark:bg-[#12151C] space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nouveau mot de passe (min. 6 car.)"
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-blue-500"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirmer le mot de passe"
                  className="h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPasswordEditorOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {savingPassword ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>Enregistrer</span>
                </button>
              </div>
            </form>
          )}
        </SettingsSection>

        {/* ═══════════════════════════════════════════════════════════════
            3. APPARENCE & CONFORT
        ═══════════════════════════════════════════════════════════════ */}
        <SettingsSection title="Apparence & Confort">
          <SettingsRow
            icon={isDark ? Sun : Moon}
            title={isDark ? 'Mode sombre activé' : 'Mode clair activé'}
            description="Thème visuel de votre espace Hajj"
            accent
            right={
              <ToggleSwitch
                label="Basculer le mode sombre"
                checked={isDark}
                onChange={() => {
                  hapticImpact('light')
                  toggleTheme()
                }}
              />
            }
          />

          <SettingsRow
            icon={Sparkles}
            title="Animation d’ouverture"
            description="Afficher l’animation progressive au lancement de l’application"
            right={
              <ToggleSwitch
                label="Activer l'animation d'ouverture"
                checked={prefs.splashAnimationEnabled}
                onChange={(next) => {
                  hapticTap()
                  update({ splashAnimationEnabled: next })
                }}
              />
            }
          />

          <SettingsRow
            icon={Vibrate}
            title="Retours haptiques (vibrations)"
            description="Micro-vibrations tactiles lors des clics et confirmations sur mobile"
            right={
              <ToggleSwitch
                label="Activer les vibrations haptiques"
                checked={prefs.hapticsEnabled}
                onChange={(next) => {
                  update({ hapticsEnabled: next })
                  if (next) hapticSuccess()
                }}
              />
            }
          />

          <SettingsRow
            icon={Keyboard}
            title="Clavier montants intégré (mobile)"
            description="Pavé numérique rapide 0 ms pour la saisie des paiements et forfaits"
            right={
              <ToggleSwitch
                label="Activer le clavier montants intégré"
                checked={prefs.amountKeypadEnabled}
                onChange={(next) => {
                  hapticTap()
                  update({ amountKeypadEnabled: next })
                }}
              />
            }
          />

          <SettingsRow
            icon={Smartphone}
            title="Garder l’écran allumé"
            description="Empêche la mise en veille pendant le scan de passeports ou les saisies"
            right={
              <ToggleSwitch
                label="Empêcher la mise en veille de l'écran"
                checked={prefs.keepScreenAwake}
                onChange={(next) => {
                  hapticTap()
                  update({ keepScreenAwake: next })
                }}
              />
            }
          />
        </SettingsSection>

        {/* ═══════════════════════════════════════════════════════════════
            4. MÉTIER HAJJ & COMPTABILITÉ (DIRECTION)
        ═══════════════════════════════════════════════════════════════ */}
        <SettingsSection
          title="Métier Hajj & Comptabilité"
          badge={isDirection ? 'Direction' : 'Lecture'}
        >
          {/* Campagne Hajj active */}
          <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#2563EB]/15 text-blue-600 dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <Calendar size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                  Campagne Hajj active
                </p>
                <p className="text-[11.5px] font-medium text-slate-500 dark:text-[#737D8F]">
                  Année affichée par défaut sur le tableau de bord et la comptabilité
                </p>
              </div>
            </div>
            <select
              value={String(selectedYear)}
              onChange={(e) => {
                hapticTap()
                const v = e.target.value
                setSelectedYear(v === 'all' ? 'all' : parseInt(v, 10))
                nativeToast(`Campagne ${v === 'all' ? 'Toutes années' : v} sélectionnée`, 'success')
              }}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-[#2E3444] bg-white dark:bg-[#1E222B] text-xs font-bold text-slate-900 dark:text-[#F1F5F9] self-start sm:self-auto cursor-pointer"
            >
              <option value="all">Toutes les campagnes</option>
              {availableYears.map((y) => (
                <option key={y} value={String(y)}>
                  Hajj {y}
                </option>
              ))}
            </select>
          </div>

          {isDirection && (
            <>
              {/* Devise par défaut */}
              <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#9AA3B2] flex items-center justify-center shrink-0">
                    <Coins size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                      Devise par défaut
                    </p>
                    <p className="text-[11.5px] font-medium text-slate-500 dark:text-[#737D8F]">
                      Utilisée par défaut pour les nouveaux dossiers et encaissements
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#1E222B] self-start sm:self-auto">
                  {HAJJ_CURRENCIES.map((cur) => {
                    const active = prefs.defaultCurrency === cur.code
                    return (
                      <button
                        key={cur.code}
                        type="button"
                        onClick={() => {
                          hapticTap()
                          update({ defaultCurrency: cur.code as HajjCurrency })
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'text-slate-600 dark:text-[#9AA3B2]'
                        }`}
                      >
                        {cur.shortLabel}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Tarif forfait & préfixe reçu */}
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Tarif forfait Hajj par défaut ({prefs.defaultCurrency})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={packagePriceDraft}
                      onChange={(e) => setPackagePriceDraft(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="Ex. 4500000"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold focus:outline-none focus:border-blue-500"
                    />
                    {Number(packagePriceDraft || 0) > 0 && (
                      <p className="text-[10.5px] font-semibold text-blue-600 dark:text-[#60A5FA] mt-1">
                        Aperçu : {formatHajjNumber(Number(packagePriceDraft))} {prefs.defaultCurrency}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Préfixe des numéros de reçus
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={receiptPrefixDraft}
                      onChange={(e) => setReceiptPrefixDraft(e.target.value.toUpperCase())}
                      placeholder="REC"
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-bold uppercase focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveBusinessDefaults}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold hover:bg-blue-700 cursor-pointer"
                  >
                    <Save size={14} />
                    <span>Enregistrer les valeurs</span>
                  </button>
                </div>
              </div>

              {/* Seuil alerte validité passeport */}
              <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#9AA3B2] flex items-center justify-center shrink-0">
                    <Shield size={18} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                      Alerte expiration passeport
                    </p>
                    <p className="text-[11.5px] font-medium text-slate-500 dark:text-[#737D8F]">
                      Prévenir si un passeport expire avant ce délai
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#1E222B] self-start sm:self-auto">
                  {([3, 6, 9, 12] as PassportAlertMonths[]).map((months) => {
                    const active = prefs.passportExpiryAlertMonths === months
                    return (
                      <button
                        key={months}
                        type="button"
                        onClick={() => {
                          hapticTap()
                          update({ passportExpiryAlertMonths: months })
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white shadow-xs'
                            : 'text-slate-600 dark:text-[#9AA3B2]'
                        }`}
                      >
                        {months} mois
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Modèle WhatsApp */}
              <SettingsRow
                icon={MessageSquare}
                title="Modèle de message WhatsApp"
                description="Message pré-rempli pour les relances de solde et envois aux pèlerins"
                onClick={() => {
                  hapticTap()
                  setWhatsappEditorOpen((v) => !v)
                }}
                right={
                  <ChevronRight
                    size={17}
                    className={`text-slate-400 transition-transform ${
                      whatsappEditorOpen ? 'rotate-90' : ''
                    }`}
                  />
                }
              />
              {whatsappEditorOpen && (
                <div className="p-4 bg-slate-50/70 dark:bg-[#12151C] space-y-3">
                  <textarea
                    rows={3}
                    value={whatsappDraft}
                    onChange={(e) => setWhatsappDraft(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-200 bg-white text-xs font-medium leading-relaxed focus:outline-none focus:border-blue-500"
                  />
                  <p className="text-[11px] font-medium text-slate-500 dark:text-[#737D8F]">
                    Variables disponibles : <code className="font-mono font-bold">{'{nom}'}</code>,{' '}
                    <code className="font-mono font-bold">{'{agence}'}</code>,{' '}
                    <code className="font-mono font-bold">{'{paye}'}</code>,{' '}
                    <code className="font-mono font-bold">{'{reste}'}</code>
                  </p>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setWhatsappEditorOpen(false)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveWhatsappTemplate}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                    >
                      <Save size={14} />
                      <span>Enregistrer</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </SettingsSection>

        {/* ═══════════════════════════════════════════════════════════════
            5. NOTIFICATIONS & ALERTES
        ═══════════════════════════════════════════════════════════════ */}
        <SettingsSection title="Notifications & Alertes">
          <SettingsRow
            icon={Bell}
            title="Notifications Push sur cet appareil"
            description="Points matin/soir, alertes système et test d’envoi"
            accent
            onClick={() => {
              hapticTap()
              setPushSheetOpen(true)
            }}
            right={
              <>
                <span
                  className={`text-[10.5px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                    pushEnabled
                      ? 'bg-blue-50 text-blue-600 dark:bg-[#2563EB]/15 dark:text-[#60A5FA]'
                      : 'bg-slate-100 text-slate-500 dark:bg-[#1E222B] dark:text-[#737D8F]'
                  }`}
                >
                  {pushEnabled === null ? '…' : pushEnabled ? 'Activées' : 'Inactives'}
                </span>
                <ChevronRight size={17} className="text-slate-400" />
              </>
            }
          />

          {isDirection && (
            <>
              <SettingsRow
                icon={Coins}
                title="Alertes Direction — Encaissements"
                description="Notification temps réel dès qu’un paiement est enregistré par l’équipe"
                right={
                  <ToggleSwitch
                    label="Alertes temps réel encaissements"
                    checked={prefs.directorAlertPayments}
                    onChange={(next) => {
                      hapticTap()
                      update({ directorAlertPayments: next })
                    }}
                  />
                }
              />
              <SettingsRow
                icon={Users}
                title="Alertes Direction — Nouveaux pèlerins"
                description="Notification temps réel à chaque inscription d’un nouveau pèlerin"
                right={
                  <ToggleSwitch
                    label="Alertes temps réel nouveaux pèlerins"
                    checked={prefs.directorAlertPilgrims}
                    onChange={(next) => {
                      hapticTap()
                      update({ directorAlertPilgrims: next })
                    }}
                  />
                }
              />
              <SettingsRow
                icon={Volume2}
                title="Son discret des alertes Direction"
                description="Jouer un carillon doux à l’arrivée d’une alerte en direct"
                right={
                  <ToggleSwitch
                    label="Son des alertes Direction"
                    checked={prefs.directorAlertSound}
                    onChange={(next) => {
                      hapticTap()
                      update({ directorAlertSound: next })
                    }}
                  />
                }
              />
            </>
          )}

          {isAdmin && (
            <Link href="/hajj/admin/notifications" className="block">
              <SettingsRow
                icon={Bell}
                title="Centre Push Administrateur"
                description="Gérer les diffusions globales et le suivi des abonnements"
                right={<ChevronRight size={17} className="text-slate-400" />}
              />
            </Link>
          )}
        </SettingsSection>

        {/* ═══════════════════════════════════════════════════════════════
            6. DONNÉES, HORS-LIGNE & STOCKAGE
        ═══════════════════════════════════════════════════════════════ */}
        <SettingsSection title="Données, Hors-ligne & Stockage">
          <SettingsRow
            icon={isOffline ? CloudOff : Cloud}
            title={
              isOffline
                ? 'Mode hors-ligne actif'
                : isSyncing
                  ? 'Synchronisation en cours…'
                  : 'Base locale synchronisée'
            }
            description={`Dernière synchro : ${lastSyncedLabel} • ${pendingUploadsCount} modification${pendingUploadsCount > 1 ? 's' : ''} en attente`}
            accent={!isOffline}
            right={
              <button
                type="button"
                disabled={isChecking}
                onClick={() => {
                  hapticTap()
                  void recheckConnection()
                  nativeToast('Vérification de la connexion lancée.', 'info')
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-xs font-bold text-slate-700 dark:text-[#F1F5F9] hover:bg-slate-200/70 disabled:opacity-50 cursor-pointer"
              >
                {isOffline ? (
                  <WifiOff size={13} />
                ) : (
                  <RefreshCw size={13} className={isChecking || isSyncing ? 'animate-spin' : ''} />
                )}
                <span>Vérifier</span>
              </button>
            }
          />

          <SettingsRow
            icon={FolderDown}
            title="Mes téléchargements"
            description="Accéder à vos reçus PDF, exports Excel et archives ZIP"
            onClick={() => {
              hapticTap()
              openDownloadsDrawer()
            }}
            right={<ChevronRight size={17} className="text-slate-400" />}
          />

          {isDirection && (
            <SettingsRow
              icon={FileSpreadsheet}
              title="Exporter une sauvegarde Excel"
              description={`Copie complète des pèlerins de la campagne ${selectedYear === 'all' ? 'complète' : selectedYear}`}
              onClick={handleExportCampaignBackup}
              right={
                exportingBackup ? (
                  <Loader2 size={16} className="animate-spin text-blue-600" />
                ) : (
                  <Download size={16} className="text-slate-400" />
                )
              }
            />
          )}

          <SettingsRow
            icon={Database}
            title="Vider le cache d’affichage"
            description="Nettoie les fichiers temporaires sans perdre vos données hors-ligne"
            onClick={handleClearDisplayCache}
            right={
              clearingCache ? (
                <Loader2 size={16} className="animate-spin text-blue-600" />
              ) : (
                <ChevronRight size={17} className="text-slate-400" />
              )
            }
          />

          <SettingsRow
            icon={RotateCcw}
            title="Réinitialiser mes préférences locales"
            description="Remet les réglages de sécurité, confort et alertes par défaut"
            onClick={handleResetLocalPrefs}
            right={<ChevronRight size={17} className="text-slate-400" />}
          />
        </SettingsSection>

        {/* ═══════════════════════════════════════════════════════════════
            7. APPLICATION & À PROPOS
        ═══════════════════════════════════════════════════════════════ */}
        <SettingsSection title="Application & À propos">
          <SettingsRow
            icon={Info}
            title={`Agence Pro v${APP_RELEASE_VERSION}`}
            description={`${platformLabel} • Développé par ${APP_DEV_NAME} (${APP_DEV_ROLE})`}
            right={
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-500 dark:text-[#737D8F]">
                <Wifi size={12} className={isOffline ? 'opacity-40' : 'text-blue-600 dark:text-[#60A5FA]'} />
                <span>{isOffline ? 'Hors-ligne' : 'Connecté'}</span>
              </span>
            }
          />

          <SettingsRow
            icon={RefreshCw}
            title="Vérifier les mises à jour"
            description="Rechercher une nouvelle version d’Agence Pro"
            onClick={() => {
              hapticImpact('light')
              window.dispatchEvent(new Event('agencepro:check-update'))
            }}
            right={<ChevronRight size={17} className="text-slate-400" />}
          />

          <SettingsRow
            icon={Sparkles}
            title="Nouveautés de cette version"
            description="Afficher les notes de mise à jour de la version installée"
            onClick={() => {
              hapticTap()
              window.dispatchEvent(new Event('agencepro:open-whats-new'))
            }}
            right={<ChevronRight size={17} className="text-slate-400" />}
          />

          <SettingsRow
            icon={LogOut}
            title="Se déconnecter"
            description="Fermer complètement votre session sur cet appareil"
            danger
            onClick={handleLogout}
            right={<ChevronRight size={17} className="text-slate-400" />}
          />
        </SettingsSection>
      </div>

      {/* Feuille de configuration Push existante */}
      <PushNotificationSheet
        open={pushSheetOpen}
        onClose={() => setPushSheetOpen(false)}
        onStatusChange={(enabled) => setPushEnabled(enabled)}
      />
    </div>
  )
}
