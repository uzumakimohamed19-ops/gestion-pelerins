'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Moon, Sun } from 'lucide-react'
import { useQuery } from '@powersync/react'
import { supabase, getUser } from '@/lib/supabase'
import { useUI } from '@/lib/UIContext'
import { HajjBrandMarkIcon, SettingsCompassIcon } from '@/components/icons/HajjNavIcons'
import { AgencyGlobeIcon, SealVerifiedIcon } from '@/components/icons/HajjPilgrimsIcons'
import { hapticImpact, hapticNav } from '@/lib/nativeHaptics'

type LaunchTarget = 'hajj' | 'agence' | 'parametres' | null

export default function HomePage() {
  const router = useRouter()
  const { theme, toggleTheme } = useUI()
  const isDark = theme === 'dark'

  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [nomAgence, setNomAgence] = useState<string>('')
  const [salutation, setSalutation] = useState<string>('Bonjour')
  const [launching, setLaunching] = useState<LaunchTarget>(null)

  // Préchargement silencieux des destinations pour une transition 0 ms
  useEffect(() => {
    router.prefetch('/hajj/dashboard')
    router.prefetch('/agence/dashboard')
    router.prefetch('/hajj/parametres')
  }, [router])

  // 1. Récupération immédiate de la session + cache nom agence
  useEffect(() => {
    async function loadSession() {
      try {
        const { data } = await supabase.auth.getSession()
        const uid = data.session?.user?.id
        if (uid) {
          setCurrentUserId(uid)
          const cached = localStorage.getItem(`cached_nom_agence_${uid}`)
          if (cached) setNomAgence(cached)
        } else {
          const { data: userData } = await getUser()
          if (userData?.user?.id) {
            setCurrentUserId(userData.user.id)
            const cached = localStorage.getItem(`cached_nom_agence_${userData.user.id}`)
            if (cached) setNomAgence(cached)
          }
        }
      } catch (err) {
        console.error('Erreur session accueil:', err)
      }
    }
    loadSession()
  }, [])

  // 2. Lecture temps réel du nom d'agence depuis PowerSync SQLite
  const { data: agenceData } = useQuery<{ nom_agence: string | null }>(
    `SELECT a.nom_agence
     FROM profiles p
     LEFT JOIN agences a ON p.agence_id = a.id
     WHERE p.id = ?
     LIMIT 1`,
    [currentUserId ?? '']
  )

  useEffect(() => {
    if (!currentUserId || !agenceData || agenceData.length === 0) return
    const agenceLocale = agenceData[0]?.nom_agence
    if (agenceLocale) {
      setNomAgence(agenceLocale)
      localStorage.setItem(`cached_nom_agence_${currentUserId}`, agenceLocale)
    }
  }, [agenceData, currentUserId])

  // Salutation dynamique
  useEffect(() => {
    const hour = new Date().getHours()
    setSalutation(hour >= 5 && hour < 18 ? 'Bonjour' : 'Bonsoir')
  }, [])

  // Option 1 : Transition Zoom immersif façon iOS (60 FPS GPU, zéro flash brutal)
  const handleLaunchModule = (target: 'hajj' | 'agence' | 'parametres', href: string) => {
    if (launching) return
    hapticImpact('light')
    setLaunching(target)
    window.setTimeout(() => {
      router.push(href)
    }, 310)
  }

  const isLaunchingAny = launching !== null

  return (
    <div
      className="h-dvh max-h-dvh w-full bg-[#F8F9FB] dark:bg-[#0E1014] flex flex-col justify-between items-center px-4 pb-4 sm:p-8 lg:p-12 relative select-none overflow-hidden touch-none"
      style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
    >
      {/* Verrouillage strict du scroll et suppression du décalage sidebar sur le portail */}
      <style dangerouslySetInnerHTML={{
        __html: `
          html, body {
            overflow: hidden !important;
            height: 100% !important;
            max-height: 100% !important;
            touch-action: none !important;
          }
          @media (min-width: 768px) {
            main, body, .min-h-screen {
              padding-left: 0px !important;
              margin-left: 0px !important;
            }
          }
          @media (min-width: 1024px) {
            main, body, .min-h-screen {
              padding-left: 0px !important;
              margin-left: 0px !important;
            }
          }
        `
      }} />

      {/* En-tête sobre sans halos ni dégradé */}
      <header
        style={{ willChange: 'transform, opacity' }}
        className={`text-center pt-3 sm:pt-6 max-w-2xl shrink-0 transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isLaunchingAny ? 'opacity-0 -translate-y-2 scale-[0.97]' : 'opacity-100 translate-y-0 scale-100'
        }`}
      >
        <h1 className="text-xl sm:text-4xl lg:text-[42px] font-extrabold text-slate-900 dark:text-[#F8FAFC] tracking-tight leading-tight">
          {salutation}
          {nomAgence && (
            <>
              , <span className="text-blue-600 dark:text-[#60A5FA]">{nomAgence}</span>
            </>
          )}
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-[#737D8F] font-medium">
          Choisissez votre espace de travail
        </p>
      </header>

      {/* Zone centrale : 2 espaces avec transition Zoom immersif façon iOS */}
      <main className="my-auto w-full max-w-5xl shrink-0 py-2 sm:py-6">
        <div className="flex flex-row items-start justify-center gap-6 sm:gap-14 lg:gap-24">
          {/* MODULE 1 : PÈLERINAGE */}
          <div
            style={{ willChange: 'transform, opacity' }}
            className={`flex flex-col items-center flex-1 max-w-[160px] sm:max-w-[300px] lg:max-w-[340px] transition-[transform,opacity] duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${
              launching === 'hajj'
                ? 'scale-[1.24] opacity-0'
                : isLaunchingAny
                  ? 'scale-[0.92] opacity-0'
                  : 'scale-100 opacity-100'
            }`}
          >
            <button
              type="button"
              onClick={() => handleLaunchModule('hajj', '/hajj/dashboard')}
              className="group relative flex flex-col items-center w-full focus:outline-none cursor-pointer"
            >
              <div className="relative w-32 h-32 sm:w-52 sm:h-52 lg:w-60 lg:h-60 rounded-full bg-white dark:bg-[#161920] border border-slate-200/90 dark:border-[#242935] group-hover:border-blue-500 group-hover:-translate-y-1 active:scale-94 active:border-blue-500 flex flex-col items-center justify-center transition-all duration-300">
                <HajjBrandMarkIcon
                  strokeWidth={1.35}
                  className="w-16 h-16 sm:w-24 sm:h-24 lg:w-26 lg:h-26 text-blue-600 dark:text-[#60A5FA] transition-transform duration-300 group-hover:scale-108"
                />
              </div>

              <div className="mt-4 sm:mt-5 text-center">
                <h2 className="text-sm sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] group-hover:text-blue-600 dark:group-hover:text-[#60A5FA] transition-colors">
                  Pèlerinage
                </h2>
                <p className="text-[11px] sm:text-sm font-semibold text-blue-600/90 dark:text-[#60A5FA] mt-0.5">
                  Hajj & Umrah
                </p>

                <div className="hidden sm:flex flex-col items-center gap-1.5 mt-3 text-xs text-slate-500 dark:text-[#737D8F]">
                  <span className="flex items-center gap-1.5">
                    <SealVerifiedIcon size={14} className="text-blue-600 dark:text-[#60A5FA]" />
                    <span>Gestion Nusuk & Quotas</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <SealVerifiedIcon size={14} className="text-blue-600 dark:text-[#60A5FA]" />
                    <span>Visas, Groupes & Pèlerins</span>
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* MODULE 2 : SERVICES AGENCE */}
          <div
            style={{ willChange: 'transform, opacity' }}
            className={`flex flex-col items-center flex-1 max-w-[160px] sm:max-w-[300px] lg:max-w-[340px] transition-[transform,opacity] duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${
              launching === 'agence'
                ? 'scale-[1.24] opacity-0'
                : isLaunchingAny
                  ? 'scale-[0.92] opacity-0'
                  : 'scale-100 opacity-100'
            }`}
          >
            <button
              type="button"
              onClick={() => handleLaunchModule('agence', '/agence/dashboard')}
              className="group relative flex flex-col items-center w-full focus:outline-none cursor-pointer"
            >
              <div className="relative w-32 h-32 sm:w-52 sm:h-52 lg:w-60 lg:h-60 rounded-full bg-white dark:bg-[#161920] border border-slate-200/90 dark:border-[#242935] group-hover:border-emerald-500 dark:group-hover:border-[#60A5FA] group-hover:-translate-y-1 active:scale-94 active:border-emerald-500 flex flex-col items-center justify-center transition-all duration-300">
                <AgencyGlobeIcon
                  strokeWidth={1.35}
                  className="w-16 h-16 sm:w-24 sm:h-24 lg:w-26 lg:h-26 text-emerald-600 dark:text-[#60A5FA] transition-transform duration-300 group-hover:scale-108"
                />
              </div>

              <div className="mt-4 sm:mt-5 text-center">
                <h2 className="text-sm sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] group-hover:text-emerald-600 dark:group-hover:text-[#60A5FA] transition-colors">
                  Services Agence
                </h2>
                <p className="text-[11px] sm:text-sm font-semibold text-emerald-600/90 dark:text-[#60A5FA] mt-0.5">
                  Voyages & Opérations
                </p>

                <div className="hidden sm:flex flex-col items-center gap-1.5 mt-3 text-xs text-slate-500 dark:text-[#737D8F]">
                  <span className="flex items-center gap-1.5">
                    <SealVerifiedIcon size={14} className="text-emerald-600 dark:text-[#60A5FA]" />
                    <span>Billetterie, Vols & Hôtels</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <SealVerifiedIcon size={14} className="text-emerald-600 dark:text-[#60A5FA]" />
                    <span>Visas, Transferts & Finances</span>
                  </span>
                </div>
              </div>
            </button>
          </div>
        </div>
      </main>

      {/* Barre d'outils inférieure épurée : Thème + Paramètres (sans Bilan Global) */}
      <footer
        style={{ willChange: 'transform, opacity' }}
        className={`w-full flex items-center justify-center pb-2 shrink-0 transition-[opacity,transform] duration-250 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isLaunchingAny ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="flex items-center gap-4 sm:gap-6 px-5 py-2.5 rounded-full bg-white dark:bg-[#161920] border border-slate-200/80 dark:border-[#242935]">
          <button
            type="button"
            onClick={() => {
              hapticNav()
              toggleTheme()
            }}
            className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-[#9AA3B2] hover:text-slate-900 dark:hover:text-[#F1F5F9] active:scale-95 transition-all cursor-pointer"
            title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
          >
            {isDark ? (
              <Sun size={16} strokeWidth={1.6} className="text-[#60A5FA]" />
            ) : (
              <Moon size={16} strokeWidth={1.6} className="text-blue-600" />
            )}
            <span>{isDark ? 'Mode clair' : 'Mode sombre'}</span>
          </button>

          <div className="w-px h-4 bg-slate-200 dark:bg-[#242935]" />

          <button
            type="button"
            onClick={() => handleLaunchModule('parametres', '/hajj/parametres')}
            className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-[#9AA3B2] hover:text-slate-900 dark:hover:text-[#F1F5F9] active:scale-95 transition-all cursor-pointer"
          >
            <SettingsCompassIcon size={16} className="text-blue-600 dark:text-[#60A5FA]" />
            <span>Paramètres</span>
          </button>
        </div>
      </footer>
    </div>
  )
}
