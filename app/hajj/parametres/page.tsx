'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Capacitor } from '@capacitor/core'
import { usePowerSync, useQuery, useStatus } from '@powersync/react'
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
  WifiOff,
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
import {
  MihrabLockIcon,
  PilgrimsGroupIcon,
  PushMinaretIcon,
  SettingsCompassIcon,
  SignOutPortalIcon,
  TreasuryLedgerIcon,
} from '@/components/icons/HajjNavIcons'
import {
  CalendarFluxIcon,
  DocExcelIcon,
  ExportTrayIcon,
  SealVerifiedIcon,
  TreasuryVaultIcon,
} from '@/components/icons/HajjPilgrimsIcons'

/* ── Primitives éditoriales plates (zéro empilement de cartes, zéro boîte grise) ── */

function SectionGroup({
  title,
  meta,
  children,
}: {
  title: string
  meta?: string
  children: React.ReactNode
}) {
  return (
    <section className="pt-7 first:pt-2">
      <div className="flex items-baseline justify-between pb-2.5 border-b border-slate-200/80 dark:border-[#222733]">
        <h2 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-400 dark:text-[#737D8F]">
          {title}
        </h2>
        {meta && (
          <span className="text-[10.5px] font-bold text-blue-600 dark:text-[#60A5FA]">
            {meta}
          </span>
        )}
      </div>
      <div className="divide-y divide-slate-100 dark:divide-[#1D212B]">
        {children}
      </div>
    </section>
  )
}

function Toggle({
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
        checked ? 'bg-[#2563EB]' : 'bg-slate-200 dark:bg-[#262C3A]'
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-white transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  )
}

function FlatRow({
  icon: Icon,
  title,
  description,
  right,
  onClick,
  danger = false,
  accent = false,
}: {
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
  title: string
  description?: string
  right?: React.ReactNode
  onClick?: () => void
  danger?: boolean
  accent?: boolean
}) {
  const inner = (
    <div className="flex items-center justify-between gap-4 py-4">
      <div className="flex items-start gap-3.5 min-w-0">
        <Icon
          size={19}
          strokeWidth={1.65}
          className={`mt-0.5 shrink-0 ${
            danger
              ? 'text-rose-500 dark:text-[#9AA3B2]'
              : accent
                ? 'text-blue-600 dark:text-[#60A5FA]'
                : 'text-slate-400 dark:text-[#737D8F]'
          }`}
        />
        <div className="min-w-0">
          <p
            className={`text-[14px] font-semibold leading-snug ${
              danger
                ? 'text-rose-600 dark:text-[#F1F5F9]'
                : 'text-slate-900 dark:text-[#F1F5F9]'
            }`}
          >
            {title}
          </p>
          {description && (
            <p className="text-[12px] font-normal text-slate-500 dark:text-[#737D8F] leading-relaxed mt-0.5">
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
        className="w-full text-left active:opacity-70 transition-opacity cursor-pointer"
      >
        {inner}
      </button>
    )
  }

  return <div>{inner}</div>
}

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
  const mobileTopScrolled = useScrolledTopBar(24)

  const isDark = theme === 'dark'
  const isAdmin =
    (userRole || '').toLowerCase() === 'admin' ||
    (userRole || '').toLowerCase() === 'super_admin'

  const [userEmail, setUserEmail] = useState<string>('')
  const [userId, setUserId] = useState<string>('')
  const [pushEnabled, setPushEnabled] = useState<boolean | null>(null)
  const [pushSheetOpen, setPushSheetOpen] = useState(false)

  const [agencyEditorOpen, setAgencyEditorOpen] = useState(false)
  const [pinEditorOpen, setPinEditorOpen] = useState(false)
  const [teamEditorOpen, setTeamEditorOpen] = useState(false)
  const [passwordEditorOpen, setPasswordEditorOpen] = useState(false)
  const [whatsappEditorOpen, setWhatsappEditorOpen] = useState(false)

  const [agencyNameInput, setAgencyNameInput] = useState('')
  const [agencyPhoneInput, setAgencyPhoneInput] = useState('')
  const [agencyAddressInput, setAgencyAddressInput] = useState('')
  const [agencyLogoPreview, setAgencyLogoPreview] = useState<string | null>(null)
  const [savingAgency, setSavingAgency] = useState(false)
  const logoInputRef = useRef<HTMLInputElement | null>(null)

  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [savingPin, setSavingPin] = useState(false)

  const [newProfileName, setNewProfileName] = useState('')
  const [newProfileType, setNewProfileType] = useState<WorkProfileType>('agent')
  const [newProfilePin, setNewProfilePin] = useState('')
  const [creatingProfile, setCreatingProfile] = useState(false)

  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  const [packagePriceDraft, setPackagePriceDraft] = useState('')
  const [receiptPrefixDraft, setReceiptPrefixDraft] = useState('REC')
  const [whatsappDraft, setWhatsappDraft] = useState('')

  const [exportingBackup, setExportingBackup] = useState(false)
  const [clearingCache, setClearingCache] = useState(false)

  const { data: pendingCrudRows } = useQuery<{ total: number }>(
    'SELECT COUNT(*) as total FROM ps_crud'
  )
  const pendingUploadsCount = Number(pendingCrudRows?.[0]?.total || 0)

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
    return p === 'android' ? 'Android' : p === 'ios' ? 'iOS' : p
  }, [])

  const lastSyncedLabel = useMemo(() => {
    const dt = syncStatus?.lastSyncedAt
    if (!dt) return 'En attente'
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
    if (!/^[0-9]{4}$/.test(newPin)) {
      nativeToast('Le code PIN doit comporter exactement 4 chiffres.', 'error')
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
    if (!/^[0-9]{4}$/.test(newProfilePin)) {
      nativeToast('Le code PIN doit comporter 4 chiffres.', 'error')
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
      nativeToast('Mot de passe mis à jour.', 'success')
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

      const XLSX = await import('xlsx')
      const ws = XLSX.utils.json_to_sheet(sheetData)
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Pelerins')
      const stamp = new Date().toISOString().slice(0, 10)
      const fileName = `Sauvegarde-Hajj-${selectedYear}-${stamp}.xlsx`
      const xlsxArray = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
      const xlsxBlob = new Blob([xlsxArray], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      const { saveBlobToDevice } = await import('@/lib/nativeShare')
      await saveBlobToDevice({
        blob: xlsxBlob,
        fileName,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })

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
      message: 'Rétablir tous les réglages locaux par défaut ?',
      confirmLabel: 'Réinitialiser',
      danger: true,
    })
    if (!ok) return
    reset()
    hapticSuccess()
    nativeToast('Préférences rétablies par défaut.', 'success')
  }

  return (
    <div className="min-h-screen bg-white dark:bg-[#0E1014] text-slate-900 dark:text-[#F1F5F9] pb-28 lg:pb-16">
      {/* 📱 EN-TÊTE FLOTTANT MOBILE */}
      <div
        className={`md:hidden px-5 py-3 sticky top-0 z-40 transition-colors duration-200 ${
          mobileTopScrolled
            ? 'bg-transparent dark:bg-transparent border-b border-transparent pointer-events-none'
            : 'bg-white/95 dark:bg-[#0E1014]/95 backdrop-blur-md border-b border-slate-100 dark:border-[#1D212B]'
        }`}
      >
        <div className="flex items-center gap-3 min-h-[40px]">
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
                : 'text-slate-700 dark:text-[#F1F5F9] -ml-2'
            }`}
          >
            <ArrowLeft size={20} strokeWidth={1.75} />
          </button>

          <div
            className={`min-w-0 flex-1 transition-all duration-200 ${
              mobileTopScrolled
                ? 'opacity-0 -translate-y-1.5 pointer-events-none'
                : 'opacity-100 translate-y-0'
            }`}
          >
            <h1 className="text-2xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight leading-none">
              Paramètres
            </h1>
          </div>
        </div>
      </div>

      {/* CONTENU ÉDITORIAL PLAT ET AÉRÉ */}
      <div className="max-w-[760px] mx-auto px-5 sm:px-8 pt-4 md:pt-9">
        {/* 💻 EN-TÊTE PC */}
        <div className="hidden md:flex items-end justify-between gap-4 pb-7 border-b border-slate-200/80 dark:border-[#222733]">
          <div>
            <h1 className="text-[28px] font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight leading-none">
              Paramètres
            </h1>
            <p className="text-xs font-medium text-slate-400 dark:text-[#737D8F] mt-2">
              {agencyBranding.nom_agence} · Espace Hajj
            </p>
          </div>

          <button
            type="button"
            onClick={handleLock}
            className="text-xs font-bold text-blue-600 dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            Changer de profil
          </button>
        </div>

        {/* BANDEAU PROFIL ÉPURÉ (sans boîte) */}
        <div className="flex items-center justify-between gap-4 py-6 border-b border-slate-200/80 dark:border-[#222733]">
          <div className="flex items-center gap-4 min-w-0">
            {agencyBranding.logo_url ? (
              <img
                src={agencyBranding.logo_url}
                alt={agencyBranding.nom_agence}
                className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-[#2A303E] shrink-0 bg-white"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-slate-900 dark:bg-[#2563EB] text-white font-black text-base flex items-center justify-center shrink-0">
                {(profile?.name || agencyBranding.nom_agence || 'A').charAt(0).toUpperCase()}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                  {profile?.name || 'Utilisateur'}
                </p>
                <span className="text-[11px] font-bold text-blue-600 dark:text-[#60A5FA]">
                  · {roleLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#737D8F] truncate mt-0.5">
                {agencyBranding.nom_agence}
                {userEmail ? ` · ${userEmail}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLock}
            className="text-xs font-bold text-slate-600 dark:text-[#9AA3B2] hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
          >
            Verrouiller
          </button>
        </div>

        {/* 1. IDENTITÉ AGENCE (Direction) */}
        {isDirection && (
          <SectionGroup title="Agence" meta="Direction">
            <FlatRow
              icon={Building2}
              title="Identité & logo de l’agence"
              description="Nom, téléphone, adresse et logo utilisés sur les reçus et documents PDF"
              accent
              onClick={() => {
                hapticTap()
                setAgencyEditorOpen((v) => !v)
              }}
              right={
                <ChevronRight
                  size={17}
                  strokeWidth={1.6}
                  className={`text-slate-400 transition-transform ${
                    agencyEditorOpen ? 'rotate-90' : ''
                  }`}
                />
              }
            />

            {agencyEditorOpen && (
              <form
                onSubmit={handleSaveAgencyIdentity}
                className="py-4 pl-4 ml-2 border-l-2 border-blue-600/35 space-y-4"
              >
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full border border-slate-200 dark:border-[#2A303E] flex items-center justify-center overflow-hidden shrink-0">
                    {agencyLogoPreview ? (
                      <img
                        src={agencyLogoPreview}
                        alt="Logo agence"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Building2 size={20} strokeWidth={1.5} className="text-slate-300" />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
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
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-[#60A5FA] cursor-pointer"
                    >
                      <Upload size={14} strokeWidth={1.7} />
                      <span>Changer le logo</span>
                    </button>
                    {agencyLogoPreview && (
                      <button
                        type="button"
                        onClick={() => setAgencyLogoPreview(null)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 size={13} strokeWidth={1.7} />
                        <span>Retirer</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Nom de l’agence
                    </label>
                    <input
                      type="text"
                      value={agencyNameInput}
                      onChange={(e) => setAgencyNameInput(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-medium focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Téléphone
                    </label>
                    <input
                      type="tel"
                      value={agencyPhoneInput}
                      onChange={(e) => setAgencyPhoneInput(e.target.value)}
                      placeholder="+223 70 00 00 00"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-medium focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Adresse / Ville
                    </label>
                    <input
                      type="text"
                      value={agencyAddressInput}
                      onChange={(e) => setAgencyAddressInput(e.target.value)}
                      placeholder="Bamako, Mali"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-medium focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setAgencyEditorOpen(false)}
                    className="text-xs font-semibold text-slate-400 cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={savingAgency}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {savingAgency ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    <span>Enregistrer</span>
                  </button>
                </div>
              </form>
            )}
          </SectionGroup>
        )}

        {/* 2. SÉCURITÉ & CONFIDENTIALITÉ */}
        <SectionGroup title="Sécurité & Confidentialité">
          <FlatRow
            icon={KeyRound}
            title="Modifier mon code PIN"
            description={`Profil ${profile?.name || '—'} · 4 chiffres`}
            onClick={() => {
              hapticTap()
              setPinEditorOpen((v) => !v)
            }}
            right={
              <ChevronRight
                size={17}
                strokeWidth={1.6}
                className={`text-slate-400 transition-transform ${pinEditorOpen ? 'rotate-90' : ''}`}
              />
            }
          />
          {pinEditorOpen && (
            <form
              onSubmit={handleUpdatePin}
              className="py-4 pl-4 ml-2 border-l-2 border-blue-600/35 space-y-3.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Ancien PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={oldPin}
                    onChange={(e) => setOldPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-bold tracking-[0.35em] focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Nouveau PIN (4 chiffres)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-bold tracking-[0.35em] focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Confirmer
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-bold tracking-[0.35em] focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPinEditorOpen(false)}
                  className="text-xs font-semibold text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingPin}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {savingPin ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>Mettre à jour</span>
                </button>
              </div>
            </form>
          )}

          {isDirection && (
            <>
              <FlatRow
                icon={PilgrimsGroupIcon}
                title="Profils de l’équipe"
                description={`${profiles.length} profil${profiles.length > 1 ? 's' : ''} actif${profiles.length > 1 ? 's' : ''}`}
                onClick={() => {
                  hapticTap()
                  setTeamEditorOpen((v) => !v)
                }}
                right={
                  <ChevronRight
                    size={17}
                    strokeWidth={1.6}
                    className={`text-slate-400 transition-transform ${teamEditorOpen ? 'rotate-90' : ''}`}
                  />
                }
              />

              {teamEditorOpen && (
                <div className="py-4 pl-4 ml-2 border-l-2 border-blue-600/35 space-y-4">
                  <div className="divide-y divide-slate-100 dark:divide-[#1D212B]">
                    {profiles.map((p) => (
                      <div key={p.id} className="flex items-center justify-between py-2.5 gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserCheck size={15} strokeWidth={1.6} className="text-blue-600 dark:text-[#60A5FA] shrink-0" />
                          <span className="text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] truncate">
                            {p.name}
                          </span>
                          {p.id === profile?.id && (
                            <span className="text-[10.5px] font-bold text-blue-600 dark:text-[#60A5FA]">
                              Actif
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-medium capitalize text-slate-400 dark:text-[#737D8F]">
                          {p.profile_type}
                        </span>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleCreateWorkProfile} className="pt-2 space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Nouveau profil
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={newProfileName}
                        onChange={(e) => setNewProfileName(e.target.value)}
                        placeholder="Nom"
                        className="h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-xs font-medium focus:outline-none focus:border-blue-600"
                      />
                      <select
                        value={newProfileType}
                        onChange={(e) => setNewProfileType(e.target.value as WorkProfileType)}
                        className="h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-xs font-medium focus:outline-none focus:border-blue-600"
                      >
                        <option value="agent">Agent</option>
                        <option value="intermediaire">Intermédiaire</option>
                        <option value="direction">Direction</option>
                      </select>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newProfilePin}
                        onChange={(e) => setNewProfilePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="PIN (4 chiffres)"
                        className="h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-xs font-bold tracking-[0.3em] focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={creatingProfile}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                      >
                        {creatingProfile ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                        <span>Créer</span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}

          {/* Verrouillage auto */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <MihrabLockIcon size={19} strokeWidth={1.6} className="mt-0.5 text-slate-400 dark:text-[#737D8F] shrink-0" />
              <div>
                <p className="text-[14px] font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Verrouillage automatique
                </p>
                <p className="text-[12px] text-slate-500 dark:text-[#737D8F] mt-0.5">
                  Délai d’inactivité avant retour au code PIN
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-1 pl-8 sm:pl-0">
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
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-slate-500 dark:text-[#9AA3B2] hover:bg-slate-100 dark:hover:bg-[#1E222B]'
                    }`}
                  >
                    {mins === 0 ? 'Jamais' : `${mins}m`}
                  </button>
                )
              })}
            </div>
          </div>

          <FlatRow
            icon={EyeOff}
            title="Écran de confidentialité"
            description="Floute automatiquement l’écran lorsque vous quittez l’application"
            right={
              <Toggle
                label="Activer l'écran de confidentialité"
                checked={prefs.privacyBlurEnabled}
                onChange={(next) => {
                  hapticTap()
                  update({ privacyBlurEnabled: next })
                }}
              />
            }
          />

          <FlatRow
            icon={Fingerprint}
            title="Biométrie"
            description={
              isBiometricAvailable
                ? 'Empreinte / Face ID prête sur cet appareil'
                : 'Non disponible sur ce navigateur — code PIN actif'
            }
            right={
              <span className="text-xs font-semibold text-slate-400 dark:text-[#737D8F]">
                {isBiometricAvailable ? 'Prête' : 'PIN'}
              </span>
            }
          />

          <FlatRow
            icon={SealVerifiedIcon}
            title="Mot de passe du compte"
            description="Modifier le mot de passe principal de connexion"
            onClick={() => {
              hapticTap()
              setPasswordEditorOpen((v) => !v)
            }}
            right={
              <ChevronRight
                size={17}
                strokeWidth={1.6}
                className={`text-slate-400 transition-transform ${passwordEditorOpen ? 'rotate-90' : ''}`}
              />
            }
          />
          {passwordEditorOpen && (
            <form
              onSubmit={handleUpdatePassword}
              className="py-4 pl-4 ml-2 border-l-2 border-blue-600/35 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nouveau mot de passe (min. 6 car.)"
                  className="h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-xs font-medium focus:outline-none focus:border-blue-600"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirmer"
                  className="h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-xs font-medium focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPasswordEditorOpen(false)}
                  className="text-xs font-semibold text-slate-400 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#2563EB] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {savingPassword ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>Enregistrer</span>
                </button>
              </div>
            </form>
          )}
        </SectionGroup>

        {/* 3. APPARENCE & CONFORT */}
        <SectionGroup title="Apparence & Confort">
          <FlatRow
            icon={isDark ? Sun : Moon}
            title="Mode sombre"
            description="Thème visuel de l’espace Hajj"
            accent
            right={
              <Toggle
                label="Basculer le mode sombre"
                checked={isDark}
                onChange={() => {
                  hapticImpact('light')
                  toggleTheme()
                }}
              />
            }
          />
          <FlatRow
            icon={Sparkles}
            title="Animation au lancement"
            description="Afficher l’animation progressive d’ouverture"
            right={
              <Toggle
                label="Activer l'animation au lancement"
                checked={prefs.splashAnimationEnabled}
                onChange={(next) => {
                  hapticTap()
                  update({ splashAnimationEnabled: next })
                }}
              />
            }
          />
          <FlatRow
            icon={Vibrate}
            title="Vibrations tactiles"
            description="Retours haptiques discrets sur mobile"
            right={
              <Toggle
                label="Activer les vibrations"
                checked={prefs.hapticsEnabled}
                onChange={(next) => {
                  update({ hapticsEnabled: next })
                  if (next) hapticSuccess()
                }}
              />
            }
          />
          <FlatRow
            icon={Keyboard}
            title="Clavier montants rapide"
            description="Pavé numérique intégré pour les paiements sur mobile"
            right={
              <Toggle
                label="Activer le clavier montants"
                checked={prefs.amountKeypadEnabled}
                onChange={(next) => {
                  hapticTap()
                  update({ amountKeypadEnabled: next })
                }}
              />
            }
          />
          <FlatRow
            icon={Smartphone}
            title="Garder l’écran allumé"
            description="Empêche la mise en veille pendant le scan de passeports"
            right={
              <Toggle
                label="Empêcher la mise en veille"
                checked={prefs.keepScreenAwake}
                onChange={(next) => {
                  hapticTap()
                  update({ keepScreenAwake: next })
                }}
              />
            }
          />
        </SectionGroup>

        {/* 4. HAJJ & COMPTABILITÉ */}
        <SectionGroup title="Hajj & Comptabilité" meta={isDirection ? 'Direction' : undefined}>
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3.5 min-w-0">
              <CalendarFluxIcon size={19} strokeWidth={1.6} className="mt-0.5 text-blue-600 dark:text-[#60A5FA] shrink-0" />
              <div>
                <p className="text-[14px] font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  Campagne active
                </p>
                <p className="text-[12px] text-slate-500 dark:text-[#737D8F] mt-0.5">
                  Année sélectionnée par défaut
                </p>
              </div>
            </div>
            <select
              value={String(selectedYear)}
              onChange={(e) => {
                hapticTap()
                const v = e.target.value
                setSelectedYear(v === 'all' ? 'all' : parseInt(v, 10))
                nativeToast(`Campagne ${v === 'all' ? 'Toutes' : v} active`, 'success')
              }}
              className="h-9 px-3 ml-8 sm:ml-0 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-xs font-bold text-slate-900 dark:text-[#F1F5F9] self-start sm:self-auto cursor-pointer"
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
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <TreasuryVaultIcon size={19} strokeWidth={1.6} className="mt-0.5 text-slate-400 dark:text-[#737D8F] shrink-0" />
                  <div>
                    <p className="text-[14px] font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      Devise par défaut
                    </p>
                    <p className="text-[12px] text-slate-500 dark:text-[#737D8F] mt-0.5">
                      Devise présélectionnée pour les nouveaux dossiers
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 pl-8 sm:pl-0">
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
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-500 dark:text-[#9AA3B2] hover:bg-slate-100 dark:hover:bg-[#1E222B]'
                        }`}
                      >
                        {cur.shortLabel}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="py-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pl-8">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Forfait par défaut ({prefs.defaultCurrency})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={packagePriceDraft}
                      onChange={(e) => setPackagePriceDraft(e.target.value.replace(/[^\d]/g, ''))}
                      placeholder="Ex. 4500000"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-semibold focus:outline-none focus:border-blue-600"
                    />
                    {Number(packagePriceDraft || 0) > 0 && (
                      <p className="text-[11px] font-semibold text-blue-600 dark:text-[#60A5FA] mt-1">
                        {formatHajjNumber(Number(packagePriceDraft))} {prefs.defaultCurrency}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Préfixe reçus
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={receiptPrefixDraft}
                      onChange={(e) => setReceiptPrefixDraft(e.target.value.toUpperCase())}
                      placeholder="REC"
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-sm font-semibold uppercase focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSaveBusinessDefaults}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                  >
                    <Save size={13} />
                    <span>Enregistrer</span>
                  </button>
                </div>
              </div>

              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <SealVerifiedIcon size={19} strokeWidth={1.6} className="mt-0.5 text-slate-400 dark:text-[#737D8F] shrink-0" />
                  <div>
                    <p className="text-[14px] font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      Alerte validité passeport
                    </p>
                    <p className="text-[12px] text-slate-500 dark:text-[#737D8F] mt-0.5">
                      Seuil d’alerte avant expiration
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1 pl-8 sm:pl-0">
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
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-500 dark:text-[#9AA3B2] hover:bg-slate-100 dark:hover:bg-[#1E222B]'
                        }`}
                      >
                        {months}m
                      </button>
                    )
                  })}
                </div>
              </div>

              <FlatRow
                icon={MessageSquare}
                title="Modèle WhatsApp"
                description="Texte par défaut pour les relances et reçus"
                onClick={() => {
                  hapticTap()
                  setWhatsappEditorOpen((v) => !v)
                }}
                right={
                  <ChevronRight
                    size={17}
                    strokeWidth={1.6}
                    className={`text-slate-400 transition-transform ${whatsappEditorOpen ? 'rotate-90' : ''}`}
                  />
                }
              />
              {whatsappEditorOpen && (
                <div className="py-4 pl-4 ml-2 border-l-2 border-blue-600/35 space-y-3">
                  <textarea
                    rows={3}
                    value={whatsappDraft}
                    onChange={(e) => setWhatsappDraft(e.target.value)}
                    className="w-full p-3 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-transparent text-xs leading-relaxed focus:outline-none focus:border-blue-600"
                  />
                  <p className="text-[11px] text-slate-400">
                    Variables : {'{nom}'}, {'{agence}'}, {'{paye}'}, {'{reste}'}
                  </p>
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setWhatsappEditorOpen(false)}
                      className="text-xs font-semibold text-slate-400 cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveWhatsappTemplate}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                    >
                      <Save size={13} />
                      <span>Enregistrer</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </SectionGroup>

        {/* 5. NOTIFICATIONS */}
        <SectionGroup title="Notifications">
          <FlatRow
            icon={PushMinaretIcon}
            title="Notifications Push"
            description="Points matin/soir et alertes sur cet appareil"
            accent
            onClick={() => {
              hapticTap()
              setPushSheetOpen(true)
            }}
            right={
              <>
                <span className="text-xs font-semibold text-blue-600 dark:text-[#60A5FA]">
                  {pushEnabled === null ? '…' : pushEnabled ? 'Actives' : 'Inactives'}
                </span>
                <ChevronRight size={17} strokeWidth={1.6} className="text-slate-400" />
              </>
            }
          />

          {isDirection && (
            <>
              <FlatRow
                icon={TreasuryLedgerIcon}
                title="Alertes encaissements en direct"
                description="Notification immédiate lors d’un nouveau paiement"
                right={
                  <Toggle
                    label="Alertes encaissements"
                    checked={prefs.directorAlertPayments}
                    onChange={(next) => {
                      hapticTap()
                      update({ directorAlertPayments: next })
                    }}
                  />
                }
              />
              <FlatRow
                icon={PilgrimsGroupIcon}
                title="Alertes nouveaux pèlerins"
                description="Notification immédiate lors d’une nouvelle inscription"
                right={
                  <Toggle
                    label="Alertes nouveaux pèlerins"
                    checked={prefs.directorAlertPilgrims}
                    onChange={(next) => {
                      hapticTap()
                      update({ directorAlertPilgrims: next })
                    }}
                  />
                }
              />
              <FlatRow
                icon={Volume2}
                title="Son discret des alertes"
                description="Carillon léger à la réception d’une alerte Direction"
                right={
                  <Toggle
                    label="Son des alertes"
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
              <FlatRow
                icon={PushMinaretIcon}
                title="Centre Push Administrateur"
                description="Diffusions globales et abonnements"
                right={<ChevronRight size={17} strokeWidth={1.6} className="text-slate-400" />}
              />
            </Link>
          )}
        </SectionGroup>

        {/* 6. DONNÉES & SYNCHRONISATION */}
        <SectionGroup title="Données & Synchronisation">
          <FlatRow
            icon={isOffline ? CloudOff : Cloud}
            title={
              isOffline
                ? 'Hors-ligne'
                : isSyncing
                  ? 'Synchronisation…'
                  : 'Synchronisé'
            }
            description={`Dernière synchro : ${lastSyncedLabel} · ${pendingUploadsCount} en attente`}
            accent={!isOffline}
            right={
              <button
                type="button"
                disabled={isChecking}
                onClick={() => {
                  hapticTap()
                  void recheckConnection()
                  nativeToast('Vérification réseau lancée.', 'info')
                }}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-[#60A5FA] disabled:opacity-50 cursor-pointer"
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

          <FlatRow
            icon={FolderDown}
            title="Mes téléchargements"
            description="Reçus PDF, tableaux Excel et archives ZIP"
            onClick={() => {
              hapticTap()
              openDownloadsDrawer()
            }}
            right={<ChevronRight size={17} strokeWidth={1.6} className="text-slate-400" />}
          />

          {isDirection && (
            <FlatRow
              icon={DocExcelIcon}
              title="Exporter une sauvegarde Excel"
              description={`Campagne ${selectedYear === 'all' ? 'complète' : selectedYear}`}
              onClick={handleExportCampaignBackup}
              right={
                exportingBackup ? (
                  <Loader2 size={16} className="animate-spin text-blue-600" />
                ) : (
                  <ExportTrayIcon size={16} className="text-slate-400" />
                )
              }
            />
          )}

          <FlatRow
            icon={Database}
            title="Vider le cache d’affichage"
            description="Nettoie les fichiers temporaires sans perdre vos données"
            onClick={handleClearDisplayCache}
            right={
              clearingCache ? (
                <Loader2 size={16} className="animate-spin text-blue-600" />
              ) : (
                <ChevronRight size={17} strokeWidth={1.6} className="text-slate-400" />
              )
            }
          />

          <FlatRow
            icon={RotateCcw}
            title="Réinitialiser les préférences"
            description="Rétablir tous les réglages locaux par défaut"
            onClick={handleResetLocalPrefs}
            right={<ChevronRight size={17} strokeWidth={1.6} className="text-slate-400" />}
          />
        </SectionGroup>

        {/* 7. APPLICATION */}
        <SectionGroup title="Application">
          <FlatRow
            icon={SettingsCompassIcon}
            title={`Agence Pro v${APP_RELEASE_VERSION}`}
            description={`${platformLabel} · ${APP_DEV_NAME} (${APP_DEV_ROLE})`}
          />
          <FlatRow
            icon={RefreshCw}
            title="Vérifier les mises à jour"
            onClick={() => {
              hapticImpact('light')
              window.dispatchEvent(new Event('agencepro:check-update'))
            }}
            right={<ChevronRight size={17} strokeWidth={1.6} className="text-slate-400" />}
          />
          <FlatRow
            icon={Sparkles}
            title="Nouveautés de cette version"
            onClick={() => {
              hapticTap()
              window.dispatchEvent(new Event('agencepro:open-whats-new'))
            }}
            right={<ChevronRight size={17} strokeWidth={1.6} className="text-slate-400" />}
          />
          <FlatRow
            icon={SignOutPortalIcon}
            title="Se déconnecter"
            danger
            onClick={handleLogout}
          />
        </SectionGroup>
      </div>

      <PushNotificationSheet
        open={pushSheetOpen}
        onClose={() => setPushSheetOpen(false)}
        onStatusChange={(enabled) => setPushEnabled(enabled)}
      />
    </div>
  )
}
