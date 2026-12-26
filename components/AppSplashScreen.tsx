'use client'

import { useEffect, useState } from 'react'
import { getPersistedSupabaseUserId } from '@/lib/supabase'

interface AppSplashScreenProps {
  id?: string
  statusText?: string
  exiting?: boolean
  darkOverride?: boolean
}

const WORD_AGENCE = ['A', 'G', 'E', 'N', 'C', 'E'] as const
const WORD_PRO = ['P', 'R', 'O'] as const

/**
 * Écran d'ouverture animé :
 * - Fond mat uni adapté au thème (noir profond #0E1014 en mode sombre, blanc pur #FFFFFF en mode clair)
 * - Écriture progressive animée lettre par lettre de "AGENCE PRO" avec reflet discret + filet bleu synchronisé
 * - Sortie en zoom-avant cinématographique 60 FPS GPU.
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
      className={`ap-launch-splash fixed inset-0 z-[9998] overflow-hidden flex flex-col items-center justify-center px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] select-none bg-white dark:bg-[#0E1014] transition-[opacity,transform] duration-[460ms] ease-[cubic-bezier(0.4,0,0.2,1)] ${
        exiting
          ? 'opacity-0 scale-[1.38] pointer-events-none'
          : 'opacity-100 scale-100'
      }`}
      style={{ willChange: 'transform, opacity' }}
    >
      <div className="ap-nf-stage flex flex-col items-center text-center">
        {/* Mot-symbole avec écriture progressive animée lettre par lettre */}
        <div className="relative inline-flex flex-col items-center">
          <div
            aria-label="Agence Pro"
            className="ap-nf-wordmark relative inline-flex items-baseline justify-center overflow-hidden px-1 py-1"
            style={{ fontFamily: 'var(--font-brand), sans-serif' }}
          >
            <span className="inline-flex items-baseline" aria-hidden="true">
              {WORD_AGENCE.map((letter, idx) => (
                <span
                  key={`a-${idx}`}
                  className="ap-nf-letter inline-block text-[38px] sm:text-[50px] font-extrabold tracking-[-0.04em] leading-none text-slate-950 dark:text-[#F8FAFC] uppercase"
                  style={{ animationDelay: `${80 + idx * 65}ms` }}
                >
                  {letter}
                </span>
              ))}
            </span>

            <span className="inline-block w-2.5 sm:w-3" aria-hidden="true" />

            <span className="inline-flex items-baseline" aria-hidden="true">
              {WORD_PRO.map((letter, idx) => (
                <span
                  key={`p-${idx}`}
                  className="ap-nf-letter inline-block text-[38px] sm:text-[50px] font-extrabold tracking-[-0.04em] leading-none text-[#2563EB] dark:text-[#60A5FA] uppercase"
                  style={{ animationDelay: `${515 + idx * 75}ms` }}
                >
                  {letter}
                </span>
              ))}
            </span>

            {/* Balayage lumineux discret une fois l'écriture terminée */}
            <span aria-hidden="true" className="ap-nf-sheen pointer-events-none" />
          </div>

          {/* Trait architectural bleu qui se trace de gauche à droite en même temps que le texte s'écrit */}
          <div className="ap-nf-bar mt-3 h-[3px] w-full rounded-full bg-[#2563EB] dark:bg-[#60A5FA]" />
        </div>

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
