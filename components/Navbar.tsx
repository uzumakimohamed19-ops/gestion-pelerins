'use client'

import { useEffect, useState, useMemo } from 'react'
import { supabase, getUser } from '@/lib/supabase'
import { performFullLogout } from '@/lib/sessionCleanup'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { 
  LayoutDashboard, 
  Users, 
  UserPlus, 
  FileText, 
  LogOut,
  Building2,
  ShieldCheck,
  SquareArrowRight,
  Menu,
  X,
  PieChart,
  BarChart3,
  MoreHorizontal,
  Plus,
  Globe,
  LockKeyhole,
  BedDouble,
  Bell,
  Landmark
} from 'lucide-react'
import { useWorkProfile } from '@/lib/ProfileContext'
import { useQuery } from '@powersync/react'
import { hapticNav, hapticImpact } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'

// Rayon (en px) de la courbe concave "inverted border radius"
const CONCAVE_R = 20

export default function Navbar() {
  const { hideNavbar, theme } = (function safeUseUI() {
    try {
      // dynamic import inside component to avoid server-only execution errors
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { useUI } = require('@/lib/UIContext')
      return useUI()
    } catch (e) {
      return { hideNavbar: false, theme: 'light' as const }
    }
  })()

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
  useRegisterBackOverlay(isMenuOpen, () => setIsMenuOpen(false))

  // États pour la gestion du scroll du bouton mobile
  const [isButtonVisible, setIsButtonVisible] = useState(true)
  const [lastScrollY, setLastScrollY] = useState(0)

  // 1. Détection immédiate du compte connecté
  useEffect(() => {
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

  // Défilement mobile
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY

      if (isMenuOpen) {
        setIsButtonVisible(true)
        return
      }

      if (currentScrollY > lastScrollY && currentScrollY > 20) {
        setIsButtonVisible(false)
      } else {
        setIsButtonVisible(true)
      }
      setLastScrollY(currentScrollY)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [lastScrollY, isMenuOpen])

  const handleLogout = async () => {
    clearProfile()
    setIsMenuOpen(false)
    await performFullLogout({ scope: 'local' })
    router.replace('/login')
    router.refresh()
  }

  const handleLock = () => {
    clearProfile()
    setIsMenuOpen(false)
    router.replace('/profile-selection')
  }

  // ⚖️ Gestion des permissions Hajj :
  const canAccessCompta = isDirection || isIntermediaire || canViewAmounts

  const navItems = [
    { name: 'Tableau de bord', href: '/hajj/dashboard', icon: LayoutDashboard },
    { name: 'Pèlerins', href: '/hajj/liste-pelerins', icon: Users },
    { name: 'Ajouter', href: '/hajj/ajouter-pelerin', icon: UserPlus },
    { name: 'Hôtels & Chambres', href: '/hajj/repartition-hotels', icon: BedDouble },
    { name: 'Documents', href: '/hajj/documents', icon: FileText },
    { name: 'Plateforme MDH et nusuk', href: '/hajj/nusuk', icon: Globe }, 
    ...(isDirection ? [{ name: 'État général', href: '/hajj/etat-general', icon: BarChart3 }] : []),
    ...(canAccessCompta ? [{ name: 'Comptabilité', href: '/hajj/comptabilite', icon: PieChart }] : []),
    ...(canAccessCompta ? [{ name: 'Virements', href: '/hajj/virements', icon: Landmark }] : []),
    { name: 'Quitter', href: '/', icon: SquareArrowRight },
  ]

  // Éléments fixes à gauche sur mobile
  const leftItems = useMemo(() => {
    return [
      { name: 'Tableau de bord', href: '/hajj/dashboard', icon: LayoutDashboard },
      { name: 'Pèlerins', href: '/hajj/liste-pelerins', icon: Users }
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
      {/* 🧬 INJECTION COMMANDE CSS DYNAMIQUE */}
      <style jsx global>{`
        @media (max-width: 1023px) {
          body {
            padding-bottom: calc(5.75rem + env(safe-area-inset-bottom)) !important;
          }
        }
      `}</style>

      {/* 💻 DESKTOP SIDEBAR */}
      <nav className={`hidden lg:flex flex-col justify-between w-64 fixed top-0 bottom-0 left-0 z-50 p-6 print:hidden overflow-y-auto ${isDark ? 'bg-[#202124] border-r border-[#3c4043]' : 'bg-gradient-to-b from-[#4A7DF0] via-[#6E97F2] to-[#DCE7FC]'}`}>
        
        {/* Section Haut */}
        <div className="flex flex-col gap-6">
          
          {/* LOGO & NOM AGENCE */}
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <div className="w-11 h-11 bg-white rounded-2xl flex items-center justify-center shadow-md shrink-0">
              <Building2 className="text-blue-600 w-5 h-5" />
            </div>
            <div className="flex flex-col global-logo-text min-w-0">
              {/* Drapeau du Mali */}
              <div 
                className="w-full h-[6px] rounded-[1px] flex overflow-hidden mb-1 shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),_0_1px_2px_rgba(0,0,0,0.2)] border border-black/10"
                title="Drapeau du Mali"
              >
                <div className="flex-1 bg-[#14B53A] bg-gradient-to-b from-white/30 via-transparent to-black/20" />
                <div className="flex-1 bg-[#FCD116] bg-gradient-to-b from-white/30 via-transparent to-black/20" />
                <div className="flex-1 bg-[#CE1126] bg-gradient-to-b from-white/30 via-transparent to-black/20" />
              </div>

              <span className="text-sm font-black text-white truncate uppercase tracking-tight drop-shadow-sm">
                {nomAgence}
              </span>
              <span className="text-[9px] font-semibold text-blue-50/90 uppercase tracking-widest whitespace-nowrap mt-1">
                Plateforme Hajj
              </span>
            </div>
          </Link>

          {/* LIENS DU MENU */}
          <div className="flex flex-col gap-1.5">
            {role === 'admin' && (
              <Link 
                href="/hajj/admin" 
                className="flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-bold bg-amber-400 text-amber-900 hover:bg-amber-300 transition-all mb-2 shadow-sm"
              >
                <div className="w-8 h-8 rounded-xl bg-white/40 flex items-center justify-center shrink-0">
                  <ShieldCheck size={16} />
                </div>
                <span>Admin</span>
              </Link>
            )}

            {navItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`relative flex items-center gap-3 h-11 px-3 text-sm font-semibold transition-all duration-200
                    ${isActive
                      ? 'text-blue-600 font-bold'
                      : 'rounded-2xl text-white/90 hover:bg-white/15'
                    }`}
                  style={
                    isActive
                      ? {
                          background: isDark ? '#303134' : '#f8fafc',
                          borderRadius: '24px 0 0 24px',
                          marginRight: '-24px',
                          paddingRight: '24px',
                        }
                      : undefined
                  }
                >
                  {/* Patch concave HAUT */}
                  {isActive && (
                    <span
                      aria-hidden
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: -CONCAVE_R,
                        width: CONCAVE_R,
                        height: CONCAVE_R,
                        background: `radial-gradient(circle at bottom right, ${isDark ? '#303134' : '#f8fafc'} ${CONCAVE_R}px, transparent ${CONCAVE_R + 1}px)`,
                        pointerEvents: 'none',
                      }}
                    />
                  )}

                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all
                    ${isActive ? 'bg-blue-50' : 'bg-white/20'}`}>
                    <item.icon size={16} className={isActive ? 'text-blue-600' : 'text-white'} />
                  </div>
                  <span className="truncate">{item.name}</span>

                  {/* Patch concave BAS */}
                  {isActive && (
                    <span
                      aria-hidden
                      style={{
                        position: 'absolute',
                        right: 0,
                        bottom: -CONCAVE_R,
                        width: CONCAVE_R,
                        height: CONCAVE_R,
                        background: `radial-gradient(circle at top right, ${isDark ? '#303134' : '#f8fafc'} ${CONCAVE_R}px, transparent ${CONCAVE_R + 1}px)`,
                        pointerEvents: 'none',
                      }}
                    />
                  )}
                </Link>
              )
            })}
          </div>
        </div>

        {/* Section Bas : Profil & Déconnexion */}
        <div className="pt-4 border-t border-white/25 space-y-2 shrink-0">
          {role === 'admin' && (
            <Link
              href="/hajj/admin/notifications"
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-white/15 border border-white/25 text-sm font-black text-white hover:bg-white/25 transition-all"
              title="Contrôle Notifications Push (Admin)"
            >
              <span className="flex items-center gap-2">
                <Bell size={17} />
                <span>Centre Push</span>
              </span>
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950">
                Admin
              </span>
            </Link>
          )}

          <button
            onClick={handleLock}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-2xl bg-white/15 border border-white/25 text-sm font-black text-white hover:bg-white/25 transition-all cursor-pointer"
            title="Verrouiller"
          >
            <LockKeyhole size={18} />
            <span>Verrouiller</span>
          </button>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-2 py-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white/20 border-2 border-white/40 overflow-hidden shadow-inner shrink-0">
                <Image
                  src={`https://ui-avatars.com/api/?name=${avatarFallbackName}&background=eff6ff&color=2563eb&bold=true`}
                  alt="Avatar"
                  width={36}
                  height={36}
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-white truncate">{userName || 'Utilisateur'}</span>
                <span className="text-[10px] text-blue-50/80 uppercase font-medium">{role}</span>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-2 text-white/80 hover:text-white hover:bg-white/15 rounded-xl transition-all shrink-0 cursor-pointer"
              title="Déconnexion"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </nav>

      {/* 📱 MOBILE NAV */}
      <div className="lg:hidden">
        
        {/* BARRE FIXE BAS */}
        <div 
          data-mobile-bottom-nav="true"
          className="fixed bottom-0 left-0 right-0 bg-white/85 backdrop-blur-md border-t border-slate-100 rounded-t-[2.2rem] shadow-[0_-10px_30px_rgba(0,0,0,0.04)] z-[90] flex items-center justify-between px-4 pt-1 transition-all duration-200"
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
                  className={`flex flex-col items-center justify-center gap-1 w-14 h-14 active:scale-90 transition-transform duration-150 ${isActive ? 'text-blue-600' : 'text-slate-400'}`}
                >
                  <item.icon size={22} className={isActive ? 'text-blue-600' : 'text-slate-400'} />
                  <span className={`text-[10px] font-medium truncate max-w-[65px] ${isActive ? 'text-blue-600 font-bold' : 'text-slate-400'}`}>{item.name.split(' ')[0]}</span>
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
              className={`w-16 h-16 rounded-full flex items-center justify-center text-white shadow-lg transition-all duration-300 active:scale-95 border-4 border-white cursor-pointer
                ${isMenuOpen 
                  ? 'bg-rose-500 rotate-45 shadow-rose-300' 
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
                className="flex flex-col items-center justify-center gap-1 w-14 h-14 text-slate-400 active:scale-90 transition-transform duration-150"
              >
                <item.icon size={22} className="text-slate-400" />
                <span className="text-[10px] font-medium text-slate-400 truncate max-w-[65px]">{item.name.split(' ')[0]}</span>
              </Link>
            ))}
          </div>
        </div>

        {/* FOND FLOU */}
        <div 
          className={`fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[85] transition-opacity duration-300 
            ${isMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
          onClick={() => {
            hapticNav()
            setIsMenuOpen(false)
          }}
        />

        {/* TIROIR MOBILE */}
        <div 
          className={`fixed bottom-0 left-0 right-0 z-[88] bg-white rounded-t-[2.5rem] border-t border-slate-100 shadow-2xl p-6 max-h-[78vh] overflow-y-auto transition-transform duration-500 cubic-bezier(0.32, 0.94, 0.6, 1)
            ${isMenuOpen ? 'translate-y-0' : 'translate-y-full'}`}
          style={{
            paddingBottom: 'calc(6.5rem + env(safe-area-inset-bottom))',
          }}
        >
          <div className="w-12 h-1 bg-slate-200 rounded-full mx-auto mb-5" />

          <div className="flex items-center gap-4 mb-6 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center text-blue-600 font-bold shrink-0">
              <Building2 size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-slate-800 truncate">{nomAgence}</p>
              <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">Toutes les sections</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {role === 'admin' && (
              <Link
                href="/hajj/admin"
                onClick={() => {
                  hapticNav()
                  setIsMenuOpen(false)
                }}
                className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-amber-50 border border-amber-100 text-amber-700 active:scale-[0.98] transition-transform"
              >
                <ShieldCheck size={20} />
                <span className="text-[11px] font-black uppercase tracking-wide">Administration</span>
              </Link>
            )}

            {navItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  onClick={() => {
                    hapticNav()
                    setIsMenuOpen(false)
                  }}
                  className={`flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl border transition-all active:scale-[0.98]
                    ${isActive
                      ? 'bg-blue-600 border-blue-600 text-white font-bold shadow-lg'
                      : 'bg-slate-50/50 border-slate-100 text-slate-600'
                    }`}
                >
                  <item.icon size={19} className={isActive ? 'text-white' : 'text-slate-400'} />
                  <span className="text-[11px] font-bold tracking-tight text-center truncate w-full">
                    {item.name}
                  </span>
                </Link>
              )
            })}

            {/* Accès Centre Push réservé à l'Admin */}
            {role === 'admin' && (
              <Link
                href="/hajj/admin/notifications"
                onClick={() => {
                  hapticNav()
                  setIsMenuOpen(false)
                }}
                className="flex items-center justify-between gap-2 px-4 py-3.5 rounded-2xl bg-slate-900 text-white border border-slate-800 col-span-2 active:scale-[0.98] transition-transform"
              >
                <span className="flex items-center gap-2.5">
                  <Bell size={18} className="text-blue-400" />
                  <span className="text-xs font-black tracking-wide">Centre Push (Admin)</span>
                </span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-400 text-amber-950">
                  Contrôle
                </span>
              </Link>
            )}

            {/* Bouton de verrouillage */}
            <button
              onClick={() => {
                hapticNav()
                handleLock()
              }}
              className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-blue-50 text-blue-700 border border-blue-100 col-span-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <LockKeyhole size={19} />
              <span className="text-[11px] font-black uppercase tracking-wider">Verrouiller</span>
            </button>
            
            {/* Bouton de déconnexion */}
            <button
              onClick={() => {
                hapticImpact('medium')
                setIsMenuOpen(false)
                handleLogout()
              }}
              className="flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 col-span-2 mt-2 active:scale-[0.98] transition-transform cursor-pointer"
            >
              <LogOut size={19} />
              <span className="text-[11px] font-black uppercase tracking-wider">Déconnexion</span>
            </button>
          </div>
        </div>
      </div>

      <div className="hidden lg:block h-20" />
    </>
  )
}