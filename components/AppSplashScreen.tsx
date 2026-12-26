'use client'

import { useEffect, useState } from 'react'
import { getPersistedSupabaseUserId } from '@/lib/supabase'

interface AppSplashScreenProps {
  id?: string
  statusText?: string
  exiting?: boolean
  darkOverride?: boolean
}

/**
 * Écran d'ouverture minimaliste façon Netflix :
 * - Fond mat uni adapté au thème (noir profond #0E1014 en mode sombre, blanc pur #FFFFFF en mode clair)
 * - Typographie géométrique Plus Jakarta Sans ExtraBold avec entrée nette + filet bleu unique
 * - Sortie en zoom-avant cinématographique 60 FPS GPU (zéro bulle, zéro halo, zéro style IA).
 */
export default function AppSplashScreen({
  id,
  statusText,
  exiting = false,
}: AppSplashScreenProps) {
  const [agencyName, setAgencyName] = useState<string>('')

  useEffect(() => {
    try {
      const uid = getPersistedSupabaseUserId()
      if (uid) {
        const cached = localStorage.getItem(`cached_nom_agence_${uid}`)
        if (cached && cached.trim()) {
          setAgencyName(cached.trim())
        }
      }
    } catch {}
  }, [])

  return (
    <main
      id={id}
      aria-label="Ouverture Agence Pro"
      className={`ap-netflix-splash fixed inset-0 z-[9998] overflow-hidden flex flex-col items-center justify-center px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] select-none bg-white dark:bg-[#0E1014] transition-[opacity,transform] duration-[440ms] ease-[cubic-bezier(0.4,0,0.2,1)] ${
        exiting
          ? 'opacity-0 scale-[1.34] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
      style={{ willChange: 'transform, opacity' }}
    >
      <div className="flex flex-col items-center text-center">
        {/* Mot-symbole typographique net (Plus Jakarta Sans ExtraBold) */}
        <div className="ap-nf-wordmark flex items-baseline justify-center">
          <span
            className="text-[36px] sm:text-[46px] font-extrabold tracking-[-0.045em] leading-none text-slate-950 dark:text-[#F8FAFC] uppercase"
            style={{ fontFamily: 'var(--font-brand), sans-serif' }}
          >
            Agence
          </span>
          <span
            className="text-[36px] sm:text-[46px] font-extrabold tracking-[-0.045em] leading-none text-[#2563EB] dark:text-[#60A5FA] uppercase ml-2"
            style={{ fontFamily: 'var(--font-brand), sans-serif' }}
          >
            Pro
          </span>
        </div>

        {/* Trait architectural bleu net qui se trace de gauche à droite */}
        <div className="ap-nf-bar mt-3.5 h-[2.5px] w-16 rounded-full bg-[#2563EB]" />

        {/* Nom de l'agence connecté (discret, si déjà connu) */}
        {agencyName && (
          <p
            className="ap-nf-sub mt-4 text-[11px] font-bold tracking-[0.22em] uppercase text-slate-400 dark:text-[#737D8F] max-w-[260px] truncate"
            style={{ fontFamily: 'var(--font-brand), sans-serif' }}
          >
            {agencyName}
          </p>
        )}

        {statusText && (
          <p className="mt-4 text-[11px] font-semibold text-slate-400 dark:text-[#737D8F]">
            {statusText}
          </p>
        )}
      </div>
    </main>
  )
}
