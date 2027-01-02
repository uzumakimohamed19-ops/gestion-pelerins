'use client'

import { useEffect, useState, useMemo, useCallback } from 'react'
import { supabase, getUser, getPersistedSupabaseUserId } from '@/lib/supabase'
import { performFullLogout } from '@/lib/sessionCleanup'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { Plus, Moon, Sun, X, RefreshCw, FolderDown, Eye, EyeOff } from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { APP_RELEASE_VERSION } from '@/lib/appChangelog'
import { openDownloadsDrawer } from '@/lib/nativeDownloads'
import { useHajjAmountPrivacy } from '@/lib/hajjAmountPrivacy'
import AmountPrivacyPinModal from '@/components/hajj/AmountPrivacyPinModal'
import { nativeToast } from '@/lib/nativeFeedback'
import { useNativeSheetSwipe, NativeSheetGrabber } from '@/components/ui/NativeBottomSheet'
import {
  HajjBrandMarkIcon,
  KaabaDashboardIcon,
  PilgrimsGroupIcon,
  PassportAddIcon,
  MedinaHotelIcon,
  VisaPassportOpenIcon,
  QiblaCompassStatsIcon,
  CampaignCompareIcon,
  TreasuryLedgerIcon,
  FlightTransferIcon,
  ArchwayExitIcon,
  MihrabLockIcon,
  AdminSealIcon,
  PushMinaretIcon,
  SettingsCompassIcon,
  SignOutPortalIcon,
} from '@/components/icons/HajjNavIcons'
import { useUI } from '@/lib/UIContext'
import { useWorkProfile } from '@/lib/ProfileContext'
import { useQuery } from '@powersync/react'
import { hapticNav, hapticImpact } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'

// Rayon (en px) de la courbe concave "inverted border radius"
const CONCAVE_R = 20

export default function Navbar() {
  const { hideNavbar, theme, toggleTheme } = useUI()

  // 🔑 Récupération des permissions du profil connecté
  const { isDirection, isIntermediaire, canViewAmounts, clearProfile } = useWorkProfile()
  const isDark = theme === 'dark'
  if (hideNavbar) return null
  const pathname = usePathname()
  const router = useRouter()

  // ID utilisateur connecté
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  const [nomAgence, setNomAgence] = useState<string>('Mon Agence')
  const [userName, setUserName] = useState<string>('')
  const [role, setRole] = useState<string>('staff')
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const { amountsVisible, revealAmounts, hideAmounts } = useHajjAmountPrivacy()
  const [privacyPinOpen, setPrivacyPinOpen] = useState(false)

  // Raccourci global PC « Mode Client à côté » : Ctrl+Shift+H / Cmd+Shift+H
  useEffect(() => {
    if (!canViewAmounts) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault()
        if (amountsVisible) {
          hideAmounts()
          nativeToast('Mode client activé : montants masqués', 'info')
        } else {
          setPrivacyPinOpen(true)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canViewAmounts, amountsVisible, hideAmounts])

  const handleToggleClientMode = useCallback(() => {
    if (amountsVisible) {
      hapticImpact('light')
      hideAmounts()
      nativeToast('Mode client activé : tous les montants sont masqués', 'info')
    } else {
      hapticNav()
      setIsMenuOpen(false)
      setPrivacyPinOpen(true)
    }
  }, [amountsVisible, hideAmounts])
  useRegisterBackOverlay(isMenuOpen, () => setIsMenuOpen(false))
  useLockBodyScroll(isMenuOpen)
  const {
    sheetRef: mobileDrawerRef,
    backdropRef: mobileBackdropRef,
    grabberRef: mobileGrabberRef,
    closeWithAnimation: closeMobileDrawer,
    swipeHandlers: mobileDrawerSwipe,
  } = useNativeSheetSwipe({
    open: isMenuOpen,
    onClose: () => setIsMenuOpen(false),
  })

  // 1. Détection immédiate 0ms depuis le jeton persisté + confirmation async
  useEffect(() => {
    const persistedUid = getPersistedSupabaseUserId()
    if (persistedUid) {
      setCurrentUserId(persistedUid)
      try {
        const cachedAgence = localStorage.getItem(`cached_nom_agence_${persistedUid}`)
        const cachedName = localStorage.getItem(`cached_user_name_${persistedUid}`)
        const cachedRole = localStorage.getItem(`cached_user_role_${persistedUid}`)
        if (cachedAgence) setNomAgence(cachedAgence)
        if (cachedName) setUserName(cachedName)
        if (cachedRole) setRole(cachedRole)
      } catch {}
      return
    }

    async function loadCurrentUser() {
      try {
        const { data } = await supabase.auth.getSession()
        const uid = data.session?.user?.id
        if (uid) {
          setCurrentUserId(uid)
          const cachedAgence = localStorage.getItem(`cached_nom_agence_${uid}`)
          const cachedName = localStorage.getItem(`cached_user_name_${uid}`)
          const cachedRole = localStorage.getItem(`cached_user_role_${uid}`)
          if (cachedAgence) setNomAgence(cachedAgence)
          if (cachedName) setUserName(cachedName)
          if (cachedRole) setRole(cachedRole)
        } else {
          const { data: userData } = await getUser()
          if (userData?.user?.id) {
            setCurrentUserId(userData.user.id)
          }
        }
      } catch (err) {
        console.error('Erreur session utilisateur:', err)
      }
    }
    loadCurrentUser()
  }, [])

  // 2. ⚡ Requête PowerSync SQLite
  const { data: profileData } = useQuery<{
    role: string | null
    full_name: string | null
    nom_agence: string | null
  }>(
    `SELECT p.role, p.full_name, a.nom_agence
     FROM profiles p
     LEFT JOIN agences a ON p.agence_id = a.id
     WHERE p.id = ?
     LIMIT 1`,
    [currentUserId ?? '']
  )

  // 3. Mise à jour automatique des données profil
  useEffect(() => {
    if (!currentUserId || !profileData || profileData.length === 0) return

    const current = profileData[0]
    if (current) {
      if (current.nom_agence) {
        setNomAgence(current.nom_agence)
        localStorage.setItem(`cached_nom_agence_${currentUserId}`, current.nom_agence)
      }
      if (current.full_name) {
        setUserName(current.full_name)
        localStorage.setItem(`cached_user_name_${currentUserId}`, current.full_name)
      }
      if (current.role) {
        setRole(current.role)
        localStorage.setItem(`cached_user_role_${currentUserId}`, current.role)
      }
    }
  }, [profileData, currentUserId])

  const handleLogout = useCallback(async () => {
    clearProfile()
    setIsMenuOpen(false)
    await performFullLogout({ scope: 'local' })
    router.replace('/login')
    router.refresh()
  }, [clearProfile, router])

  const handleLock = useCallback(() => {
    clearProfile()
    setIsMenuOpen(false)
    router.replace('/profile-selection')
  }, [clearProfile, router])

  // ⚖️ Gestion des permissions Hajj :
  const canAccessCompta = isDirection || isIntermediaire || canViewAmounts

  const navItems = useMemo(
    () => [
      { name: 'Tableau de bord', href: '/hajj/dashboard', icon: KaabaDashboardIcon },
      { name: 'Pèlerins', href: '/hajj/liste-pelerins', icon: PilgrimsGroupIcon },
      { name: 'Ajouter', href: '/hajj/ajouter-pelerin', icon: PassportAddIcon },
      { name: 'Hôtels & Chambres', href: '/hajj/repartition-hotels', icon: MedinaHotelIcon },
      { name: 'Documents', href: '/hajj/documents', icon: VisaPassportOpenIcon },
      ...(isDirection ? [{ name: 'État général', href: '/hajj/etat-general', icon: QiblaCompassStatsIcon }] : []),
      ...(isDirection ? [{ name: 'Comparateur', href: '/hajj/comparateur', icon: CampaignCompareIcon }] : []),
      ...(canAccessCompta ? [{ name: 'Comptabilité', href: '/hajj/comptabilite', icon: TreasuryLedgerIcon }] : []),
      ...(canAccessCompta ? [{ name: 'Virements', href: '/hajj/virements', icon: FlightTransferIcon }] : []),
      { name: 'Paramètres', href: '/hajj/parametres', icon: SettingsCompassIcon },
      { name: 'Quitter', href: '/', icon: ArchwayExitIcon },
    ],
    [isDirection, canAccessCompta]
  )

  const mobileGridItems = useMemo(
    () => navItems.filter((item) => item.href !== '/'),
    [navItems]
  )

  // Éléments fixes à gauche sur mobile
  const leftItems = useMemo(() => {
    return [
      { name: 'Tableau de bord', href: '/hajj/dashboard', icon: KaabaDashboardIcon },
      { name: 'Pèlerins', href: '/hajj/liste-pelerins', icon: PilgrimsGroupIcon }
    ]
  }, [])

  // Éléments de droite sur mobile
  const rightItems = useMemo(() => {
    return navItems.filter(item => 
      item.href !== '/hajj/dashboard' && 
      item.href !== '/hajj/liste-pelerins' && 
      pathname !== item.href
    ).slice(0, 2)
  }, [pathname, navItems])

  if (pathname === '/login') return null

  const avatarFallbackName = encodeURIComponent(userName || nomAgence || 'User')

  return (
    <>
      {/* 🧬 INJECTION COMMANDE CSS DYNAMIQUE (sur main pour éviter toute fuite du fond body sur iOS) */}
      <style jsx global>{`
        @media (max-width: 1023px) {
          .hajj-main-content {
            padding-bottom: calc(5.75rem + env(safe-area-inset-bottom)) !important;
          }
        }
      `}</style>

      {/* 💻 DESKTOP SIDEBAR */}
      <nav
        className={`hidden lg:flex flex-col justify-between w-64 fixed top-0 bottom-0 left-0 z-50 p-6 print:hidden overflow-y-auto overflow-x-hidden no-scrollbar ${
          isDark
            ? 'bg-[#161920]'
            : 'bg-gradient-to-b from-[#4A7DF0] via-[#6E97F2] to-[#DCE7FC]'
        }`}
      >
        {/* Filet vertical ultra-discret en mode sombre — recouvert proprement par l'onglet actif z-10 */}
        {isDark && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-px bg-[#222733] z-0"
          />
        )}

        {/* Section Haut */}
        <div className="flex flex-col gap-6 relative z-10">
          
          {/* LOGO & NOM AGENCE */}
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                isDark
                  ? 'bg-[#1E222B] border border-[#2A303E]'
                  : 'bg-white shadow-md'
              }`}
            >
              <HajjBrandMarkIcon size={22} className={isDark ? 'text-[#60A5FA]' : 'text-blue-600'} />
            </div>
            <div className="flex flex-col global-logo-text min-w-0">
              {/* Drapeau du Mali */}
              <div 
                className="w-full h-[6px] rounded-[1px] flex overflow-hidden mb-1 shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),_0_1px_2px_rgba(0,0,0,0.2)] border border-black/15"
                title="Drapeau du Mali"
              >
                <div className="flex-1 bg-[#14B53A]" />
                <div className="flex-1 bg-[#FCD116]" />
                <div className="flex-1 bg-[#CE1126]" />
              </div>

              <span className={`text-sm font-black truncate uppercase tracking-tight ${isDark ? 'text-[#F1F5F9]' : 'text-white drop-shadow-sm'}`}>
                {nomAgence}
              </span>
              <span className={`text-[9px] font-semibold uppercase tracking-widest whitespace-nowrap mt-1 ${isDark ? 'text-[#737D8F]' : 'text-blue-50/90'}`}>
                Plateforme Hajj
              </span>
            </div>
          </Link>

          {/* LIENS DU MENU */}
          <div className="flex flex-col gap-1.5">
            {role === 'admin' && (
              <Link 
                href="/hajj/admin" 
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold transition-all mb-2 ${
                  isDark
                    ? 'bg-[#2563EB]/15 border border-[#2563EB]/30 text-[#60A5FA] hover:bg-[#2563EB]/25'
                    : 'bg-amber-400 text-amber-900 hover:bg-amber-300'
                }`}
              >
                <AdminSealIcon size={19} className="shrink-0" />
                <span>Admin</span>
              </Link>
            )}

            {navItems.map((item) => {
              const isActive = pathname === item.href
              const activeSurface = isDark ? '#0E1014' : '#f8fafc'
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onMouseEnter={() => router.prefetch(item.href)}
                  className={`relative flex items-center gap-3 h-11 px-3 text-sm font-semibold transition-all duration-200
                    ${isActive
                      ? isDark
                        ? 'text-[#60A5FA] font-bold z-10'
                        : 'text-blue-600 font-bold z-10'
                      : isDark
                        ? 'rounded-2xl text-[#9AA3B2] hover:bg-[#1E222B] hover:text-[#F1F5F9]'
                        : 'rounded-2xl text-white/90 hover:bg-white/15'
                    }`}
                  style={
                    isActive
                      ? {
                          background: activeSurface,
                          borderRadius: '24px 0 0 24px',
                          marginRight: '-24px',
                          paddingRight: '24px',
                        }
                      : undefined
                  }
                >
                  {/* Touche de transition HAUT (identique au mode clair, alignée sur #0E1014 en sombre) */}
                  {isActive && (
                    <span
                      aria-hidden
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: -CONCAVE_R,
                        width: CONCAVE_R,
                        height: CONCAVE_R,
                        background: `radial-gradient(circle at bottom right, ${activeSurface} ${CONCAVE_R}px, transparent ${CONCAVE_R + 1}px)`,
                        pointerEvents: 'none',
                      }}
                    />
                  )}

                  <item.icon
                    size={19}
                    active={isActive}
                    className={`shrink-0 transition-colors ${
                      isActive
                        ? isDark
                          ? 'text-[#60A5FA]'
                          : 'text-blue-600'
                        : isDark
                          ? 'text-[#8C96A8]'
                          : 'text-white'
                    }`}
                  />
                  <span className="truncate">{item.name}</span>

                  {/* Touche de transition BAS (identique au mode clair, alignée sur #0E1014 en sombre) */}
                  {isActive && (
                    <span
                      aria-hidden
                      style={{
                        position: 'absolute',
                        right: 0,
                        bottom: -CONCAVE_R,
                        width: CONCAVE_R,
                        height: CONCAVE_R,
                        background: `radial-gradient(circle at top right, ${activeSurface} ${CONCAVE_R}px, transparent ${CONCAVE_R + 1}px)`,
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </Link>
              )
            })}
          </div>
        </div>

        {/* Section Bas : Apparence, Profil & Déconnexion */}
        <div className={`pt-4 space-y-2 shrink-0 relative z-10 border-t ${isDark ? 'border-[#222733]' : 'border-white/25'}`}>
          {role === 'admin' && (
            <Link
              href="/hajj/admin/notifications"
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-sm font-black transition-all ${
                isDark
                  ? 'bg-[#1E222B] border-[#2A303E] text-[#F1F5F9] hover:bg-[#252A36]'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
              title="Contrôle Notifications Push (Admin)"
            >
              <span className="flex items-center gap-2">
                <PushMinaretIcon size={17} className={isDark ? 'text-[#60A5FA]' : ''} />
                <span>Centre Push</span>
              </span>
              <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${isDark ? 'bg-[#2563EB] text-white' : 'bg-amber-400 text-amber-950'}`}>
                Admin
              </span>
            </Link>
          )}

          {/* Bouton Mode Client à côté (confidentialité instantanée multi-pages) */}
          {canViewAmounts && (
            <button
              type="button"
              onClick={handleToggleClientMode}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                !amountsVisible
                  ? isDark
                    ? 'bg-[#2563EB]/20 border-[#2563EB]/40 text-[#60A5FA]'
                    : 'bg-slate-900/35 border-white/30 text-white'
                  : isDark
                    ? 'bg-[#1E222B] border-[#2A303E] text-[#F1F5F9] hover:bg-[#252A36]'
                    : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
              title="Mode client à côté (Ctrl+Shift+H) : masque tous les montants et marges"
            >
              <span className="flex items-center gap-2.5">
                {amountsVisible ? (
                  <EyeOff size={16} className={isDark ? 'text-[#9AA3B2]' : 'text-white'} />
                ) : (
                  <Eye size={16} className={isDark ? 'text-[#60A5FA]' : 'text-white'} />
                )}
                <span>{amountsVisible ? 'Mode client' : 'Client actif'}</span>
              </span>
              <span
                className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${
                  !amountsVisible ? 'bg-[#2563EB] justify-end' : 'bg-white/25 justify-start'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-white" />
              </span>
            </button>
          )}

          {/* Bouton Mode Sombre / Mode Clair */}
          <button
            type="button"
            onClick={toggleTheme}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
              isDark
                ? 'bg-[#1E222B] border-[#2A303E] text-[#F1F5F9] hover:bg-[#252A36]'
                : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
            }`}
            title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
          >
            <span className="flex items-center gap-2.5">
              {isDark ? (
                <Sun size={16} className="text-[#60A5FA]" />
              ) : (
                <Moon size={16} className="text-white" />
              )}
              <span>{isDark ? 'Mode clair' : 'Mode sombre'}</span>
            </span>
            <span
              className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${
                isDark ? 'bg-[#2563EB] justify-end' : 'bg-white/25 justify-start'
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-white" />
            </span>
          </button>

          <button
            onClick={handleLock}
            className={`w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl border text-sm font-black transition-all cursor-pointer ${
              isDark
                ? 'bg-[#1E222B] border-[#2A303E] text-[#F1F5F9] hover:bg-[#252A36]'
                : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
            }`}
            title="Verrouiller"
          >
            <MihrabLockIcon size={17} className={isDark ? 'text-[#9AA3B2]' : ''} />
            <span>Verrouiller</span>
          </button>

          <div
            className={`flex items-center justify-between gap-3 rounded-2xl px-2 py-2 ${
              isDark ? 'bg-[#12151C] border border-[#222733]' : 'bg-white/10'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-9 h-9 rounded-full overflow-hidden shrink-0 ${isDark ? 'bg-[#1E222B] border border-[#2A303E]' : 'bg-white/20 border-2 border-white/40 shadow-inner'}`}>
                <Image
                  src={`https://ui-avatars.com/api/?name=${avatarFallbackName}&background=${isDark ? '1e222b' : 'eff6ff'}&color=${isDark ? '60a5fa' : '2563eb'}&bold=true`}
                  alt="Avatar"
                  width={36}
                  height={36}
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className={`text-xs font-bold truncate ${isDark ? 'text-[#F1F5F9]' : 'text-white'}`}>{userName || 'Utilisateur'}</span>
                <span className={`text-[10px] uppercase font-medium ${isDark ? 'text-[#737D8F]' : 'text-blue-50/80'}`}>{role}</span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className={`p-2 rounded-xl transition-all shrink-0 cursor-pointer ${
                isDark
                  ? 'text-[#737D8F] hover:text-[#F1F5F9] hover:bg-[#1E222B]'
                  : 'text-white/80 hover:text-white hover:bg-white/15'
              }`}
              title="Déconnexion"
            >
              <SignOutPortalIcon size={18} />
            </button>
          </div>
        </div>
      </nav>

      {/* 📱 MOBILE NAV */}
      <div className="lg:hidden">
        
        {/* BARRE FIXE BAS */}
        <div 
          data-mobile-bottom-nav="true"
          className={`fixed bottom-0 left-0 right-0 rounded-t-[2.2rem] z-[90] flex items-center justify-between px-4 pt-1 transition-all duration-200 ${
            isDark
              ? 'bg-[#161920]/95 backdrop-blur-md border-t border-[#242935]'
              : 'bg-white/85 backdrop-blur-md border-t border-slate-100 shadow-[0_-10px_30px_rgba(0,0,0,0.04)]'
          }`}
          style={{
            minHeight: 'calc(4.75rem + env(safe-area-inset-bottom))',
            paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Gauche (Fixes) */}
          <div className="flex flex-1 justify-around items-center">
            {leftItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onTouchStart={() => router.prefetch(item.href)}
                  onClick={() => hapticNav()}
                  className={`flex flex-col items-center justify-center gap-1 w-14 h-14 active:scale-90 transition-transform duration-150 ${
                    isActive
                      ? isDark ? 'text-[#60A5FA]' : 'text-blue-600'
                      : isDark ? 'text-[#737D8F]' : 'text-slate-400'
                  }`}
                >
                  <item.icon size={23} active={isActive} className={isActive ? (isDark ? 'text-[#60A5FA]' : 'text-blue-600') : (isDark ? 'text-[#737D8F]' : 'text-slate-400')} />
                  <span className={`text-[10px] font-medium truncate max-w-[65px] ${isActive ? (isDark ? 'text-[#60A5FA] font-bold' : 'text-blue-600 font-bold') : (isDark ? 'text-[#737D8F]' : 'text-slate-400')}`}>{item.name.split(' ')[0]}</span>
                </Link>
              )
            })}
          </div>

          {/* Bouton central surélevé */}
          <div className="relative w-16 h-16 flex items-center justify-center shrink-0 -translate-y-4">
            <button
              onClick={() => {
                hapticImpact('light')
                setIsMenuOpen(!isMenuOpen)
              }}
              className={`w-16 h-16 rounded-full flex items-center justify-center text-white transition-all duration-300 active:scale-95 border-4 cursor-pointer
                ${isDark ? 'border-[#0E1014]' : 'border-white shadow-lg'}
                ${isMenuOpen 
                  ? isDark
                    ? 'bg-[#262C3A] rotate-45'
                    : 'bg-rose-500 rotate-45 shadow-rose-300'
                  : isDark
                    ? 'bg-[#2563EB]'
                    : 'bg-[#2B3A67] shadow-slate-400'}`}
            >
              <Plus size={28} className="transition-transform duration-200" />
            </button>
          </div>

          {/* Droite (Dynamiques) */}
          <div className="flex flex-1 justify-around items-center">
            {rightItems.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                onTouchStart={() => router.prefetch(item.href)}
                onClick={() => hapticNav()}
                className={`flex flex-col items-center justify-center gap-1 w-14 h-14 active:scale-90 transition-transform duration-150 ${isDark ? 'text-[#737D8F]' : 'text-slate-400'}`}
              >
                <item.icon size={23} className={isDark ? 'text-[#737D8F]' : 'text-slate-400'} />
                <span className={`text-[10px] font-medium truncate max-w-[65px] ${isDark ? 'text-[#737D8F]' : 'text-slate-400'}`}>{item.name.split(' ')[0]}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* FOND FLOU */}
        <div
          ref={mobileBackdropRef}
          className={`fixed inset-0 bg-black/55 backdrop-blur-sm z-[85] transition-opacity duration-300 
            ${isMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
          onClick={() => {
            hapticNav()
            closeMobileDrawer()
          }}
        />

        {/* TIROIR MOBILE — Aéré et équilibré sans scroll, 60 FPS GPU */}
        <div
          ref={mobileDrawerRef}
          {...mobileDrawerSwipe}
          className={`fixed bottom-0 left-0 right-0 z-[88] rounded-t-[2.25rem] border-t px-6 pt-1.5 max-h-[92dvh] overflow-y-auto no-scrollbar overscroll-contain transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]
            ${isDark ? 'bg-[#161920] border-[#242935]' : 'bg-white border-slate-100 shadow-2xl'}
            ${isMenuOpen ? 'translate-y-0' : 'translate-y-full pointer-events-none'}`}
          style={{
            paddingBottom: 'calc(5.6rem + env(safe-area-inset-bottom))',
            willChange: 'transform',
          }}
        >
          <NativeSheetGrabber grabberRef={mobileGrabberRef} className="mb-2" />

          {/* En-tête aéré */}
          <div className={`flex items-center gap-3 pb-3.5 mb-5 border-b ${isDark ? 'border-[#222733]' : 'border-slate-100'}`}>
            <HajjBrandMarkIcon
              size={24}
              strokeWidth={1.6}
              className={isDark ? 'text-[#60A5FA] shrink-0' : 'text-slate-900 shrink-0'}
            />
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-black tracking-tight truncate leading-tight ${isDark ? 'text-[#F1F5F9]' : 'text-slate-900'}`}>
                {nomAgence}
              </p>
              <p className={`text-[10px] font-bold uppercase tracking-widest mt-0.5 ${isDark ? 'text-[#737D8F]' : 'text-slate-400'}`}>
                Navigation Hajj
              </p>
            </div>
          </div>

          {/* Grille 3 colonnes aérée */}
          <div className="grid grid-cols-3 gap-x-3.5 gap-y-5">
            {role === 'admin' && (
              <Link
                href="/hajj/admin"
                onClick={() => {
                  hapticNav()
                  setIsMenuOpen(false)
                }}
                className="flex flex-col items-center justify-start gap-2 py-1.5 active:scale-90 transition-transform duration-150"
              >
                <AdminSealIcon
                  size={29}
                  strokeWidth={1.5}
                  className={
                    pathname === '/hajj/admin'
                      ? isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]'
                      : isDark ? 'text-[#D1D8E4]' : 'text-slate-800'
                  }
                />
                <span
                  className={`text-[11px] leading-tight text-center tracking-tight truncate max-w-full ${
                    pathname === '/hajj/admin'
                      ? isDark ? 'text-[#60A5FA] font-extrabold' : 'text-[#2563EB] font-extrabold'
                      : isDark ? 'text-[#9AA3B2] font-semibold' : 'text-slate-600 font-semibold'
                  }`}
                >
                  Admin
                </span>
                {pathname === '/hajj/admin' && (
                  <span className={`w-1.5 h-1.5 rounded-full -mt-1 ${isDark ? 'bg-[#60A5FA]' : 'bg-[#2563EB]'}`} />
                )}
              </Link>
            )}

            {mobileGridItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => {
                    hapticNav()
                    setIsMenuOpen(false)
                  }}
                  className="flex flex-col items-center justify-start gap-2 py-1.5 active:scale-90 transition-transform duration-150"
                >
                  <item.icon
                    size={29}
                    strokeWidth={1.5}
                    active={isActive}
                    className={
                      isActive
                        ? isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]'
                        : isDark ? 'text-[#D1D8E4]' : 'text-slate-800'
                    }
                  />
                  <span
                    className={`text-[11px] leading-tight text-center tracking-tight truncate max-w-full px-0.5 ${
                      isActive
                        ? isDark ? 'text-[#60A5FA] font-extrabold' : 'text-[#2563EB] font-extrabold'
                        : isDark ? 'text-[#9AA3B2] font-semibold' : 'text-slate-600 font-semibold'
                    }`}
                  >
                    {item.name}
                  </span>
                  {isActive && (
                    <span className={`w-1.5 h-1.5 rounded-full -mt-1 ${isDark ? 'bg-[#60A5FA]' : 'bg-[#2563EB]'}`} />
                  )}
                </Link>
              )
            })}
          </div>

          {/* Pied du tiroir aéré en paires équilibrées */}
          <div className={`mt-5 pt-3 border-t ${isDark ? 'border-[#222733]' : 'border-slate-100'}`}>
            {/* Ligne 1 : Mode client (si autorisé)  |  Mode sombre / clair  |  Quitter */}
            <div className={`grid ${canViewAmounts ? 'grid-cols-3' : 'grid-cols-2'}`}>
              {canViewAmounts && (
                <button
                  type="button"
                  onClick={handleToggleClientMode}
                  className={`flex items-center justify-center gap-1.5 py-3 active:scale-95 transition-transform cursor-pointer border-r ${
                    isDark ? 'border-[#222733]' : 'border-slate-100'
                  } ${
                    !amountsVisible
                      ? isDark ? 'text-[#60A5FA]' : 'text-blue-600'
                      : isDark ? 'text-[#E2E8F0]' : 'text-slate-800'
                  }`}
                >
                  {amountsVisible ? (
                    <EyeOff size={17} strokeWidth={1.65} />
                  ) : (
                    <Eye size={17} strokeWidth={1.65} />
                  )}
                  <span className="text-[11px] font-bold tracking-tight">
                    {amountsVisible ? 'Mode client' : 'Déverrouiller'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  hapticImpact('light')
                  toggleTheme()
                }}
                className={`flex items-center justify-center gap-2 py-3 active:scale-95 transition-transform cursor-pointer border-r ${
                  isDark ? 'border-[#222733] text-[#E2E8F0]' : 'border-slate-100 text-slate-800'
                }`}
              >
                {isDark ? (
                  <Sun size={17} strokeWidth={1.65} className="text-[#60A5FA]" />
                ) : (
                  <Moon size={17} strokeWidth={1.65} className="text-slate-700" />
                )}
                <span className="text-[11px] font-bold tracking-tight">
                  {isDark ? 'Clair' : 'Sombre'}
                </span>
              </button>

              <Link
                href="/"
                onClick={() => {
                  hapticNav()
                  setIsMenuOpen(false)
                }}
                className={`flex items-center justify-center gap-2 py-3 active:scale-95 transition-transform ${
                  isDark ? 'text-[#C4CCD9]' : 'text-slate-700'
                }`}
              >
                <ArchwayExitIcon size={17} strokeWidth={1.65} />
                <span className="text-[11px] font-bold tracking-tight">Quitter</span>
              </Link>
            </div>

            {/* Ligne 2 : Mes téléchargements (et Centre Push / Mises à jour côte à côte si applicable) */}
            <div
              className={`grid ${
                role === 'admin' || Capacitor.isNativePlatform() ? 'grid-cols-2' : 'grid-cols-1'
              } border-t ${isDark ? 'border-[#222733]' : 'border-slate-100'}`}
            >
              <button
                type="button"
                onClick={() => {
                  hapticImpact('light')
                  setIsMenuOpen(false)
                  openDownloadsDrawer()
                }}
                className={`flex items-center justify-center gap-2.5 py-3 active:scale-95 transition-transform cursor-pointer ${
                  role === 'admin' || Capacitor.isNativePlatform()
                    ? isDark ? 'border-r border-[#222733]' : 'border-r border-slate-100'
                    : ''
                } ${isDark ? 'text-[#E2E8F0]' : 'text-slate-800'}`}
              >
                <FolderDown size={18} strokeWidth={1.65} className={isDark ? 'text-[#60A5FA]' : 'text-slate-700'} />
                <span className="text-xs font-bold tracking-tight">Téléchargements</span>
              </button>

              {role === 'admin' ? (
                <Link
                  href="/hajj/admin/notifications"
                  onClick={() => {
                    hapticNav()
                    setIsMenuOpen(false)
                  }}
                  className={`flex items-center justify-center gap-2.5 py-3 active:scale-95 transition-transform ${
                    isDark ? 'text-[#D1D8E4]' : 'text-slate-800'
                  }`}
                >
                  <PushMinaretIcon size={18} strokeWidth={1.65} className={isDark ? 'text-[#60A5FA]' : 'text-slate-700'} />
                  <span className="text-xs font-bold tracking-tight">Centre Push</span>
                </Link>
              ) : Capacitor.isNativePlatform() ? (
                <button
                  type="button"
                  onClick={() => {
                    hapticImpact('light')
                    setIsMenuOpen(false)
                    window.dispatchEvent(new Event('agencepro:check-update'))
                  }}
                  className={`flex items-center justify-center gap-2.5 py-3 active:scale-95 transition-transform cursor-pointer ${
                    isDark ? 'text-[#E2E8F0]' : 'text-slate-800'
                  }`}
                >
                  <RefreshCw size={17} strokeWidth={1.65} className={isDark ? 'text-[#60A5FA]' : 'text-slate-700'} />
                  <span className="text-xs font-bold tracking-tight">v{APP_RELEASE_VERSION}</span>
                </button>
              ) : null}
            </div>

            {/* Ligne 3 : Verrouiller  |  Déconnexion */}
            <div className={`grid grid-cols-2 border-t ${isDark ? 'border-[#222733]' : 'border-slate-100'}`}>
              <button
                type="button"
                onClick={() => {
                  hapticNav()
                  handleLock()
                }}
                className={`flex items-center justify-center gap-2.5 py-3 active:scale-95 transition-transform cursor-pointer border-r ${
                  isDark ? 'border-[#222733] text-[#C4CCD9]' : 'border-slate-100 text-slate-700'
                }`}
              >
                <MihrabLockIcon size={18} strokeWidth={1.65} />
                <span className="text-xs font-bold tracking-tight">Verrouiller</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticImpact('medium')
                  setIsMenuOpen(false)
                  handleLogout()
                }}
                className={`flex items-center justify-center gap-2.5 py-3 active:scale-95 transition-transform cursor-pointer ${
                  isDark ? 'text-[#9AA3B2]' : 'text-slate-500'
                }`}
              >
                <SignOutPortalIcon size={18} strokeWidth={1.65} />
                <span className="text-xs font-bold tracking-tight">Déconnexion</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="hidden lg:block h-20" />

      <AmountPrivacyPinModal
        open={privacyPinOpen}
        onClose={() => setPrivacyPinOpen(false)}
        onVerified={() => {
          revealAmounts()
          setPrivacyPinOpen(false)
        }}
      />
    </>
  )
}