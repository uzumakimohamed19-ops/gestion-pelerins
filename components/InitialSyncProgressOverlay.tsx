'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Check, ShieldCheck } from 'lucide-react'
import { powersync } from '@/lib/powersync/db'
import { getSession, supabase } from '@/lib/supabase'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'

const SYNC_DONE_PREFIX = 'ap_initial_sync_done_'

function getSyncDoneKey(uid: string) {
  return `${SYNC_DONE_PREFIX}${uid}`
}

function MiniKaabaEmblem({ complete }: { complete: boolean }) {
  return (
    <div
      className={`w-9 h-9 rounded-xl flex items-center justify-center border-2 transition-colors duration-300 ${
        complete
          ? 'bg-[#2563EB] border-[#2563EB] text-white'
          : 'bg-[#12151C] border-[#2563EB] text-white'
      }`}
      style={{
        boxShadow: '0 4px 12px -2px rgba(15, 23, 42, 0.28)',
      }}
    >
      {complete ? (
        <Check size={17} strokeWidth={3} />
      ) : (
        <svg viewBox="0 0 32 32" fill="none" className="w-5 h-5" aria-hidden="true">
          {/* Toit isométrique de la Kaaba */}
          <path
            d="M16 5.5 L26 10.5 L16 15.5 L6 10.5 Z"
            fill="#272D3B"
            stroke="#E2E8F0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Face gauche */}
          <path
            d="M6 10.5 L16 15.5 L16 26.5 L6 21.5 Z"
            fill="#141821"
            stroke="#E2E8F0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Face droite (principale) */}
          <path
            d="M16 15.5 L26 10.5 L26 21.5 L16 26.5 Z"
            fill="#1D2230"
            stroke="#E2E8F0"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Bandeau Hizam (Kiswah) fin et authentique */}
          <path
            d="M6.4 13.8 L16 18.6 L25.6 13.8"
            className="stroke-[#D6B26E] dark:stroke-[#60A5FA]"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Bab al-Kaaba */}
          <path
            d="M19.5 19.6 L22.5 18.1 L22.5 23.2 L19.5 24.7 Z"
            className="fill-[#D6B26E] dark:fill-[#60A5FA]"
            fillOpacity="0.9"
          />
        </svg>
      )}
    </div>
  )
}

export default function InitialSyncProgressOverlay() {
  const pathname = usePathname()
  const [visible, setVisible] = useState(false)
  const [exiting, setExiting] = useState(false)
  const [progress, setProgress] = useState(1)
  const [stageIndex, setStageIndex] = useState<0 | 1 | 2>(0)
  const [allowSkip, setAllowSkip] = useState(false)

  const targetProgressRef = useRef(1)
  const completedRef = useRef(false)
  const activeUidRef = useRef<string | null>(null)
  const startedAtRef = useRef<number>(0)

  useLockBodyScroll(visible)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (pathname === '/login') {
      setVisible(false)
      setExiting(false)
      return
    }

    let cancelled = false
    let removeStatusListener: (() => void) | undefined
    let smoothTimer: number | null = null
    let finishTimer: number | null = null
    let fadeTimer: number | null = null
    let skipTimer: number | null = null

    const markSyncCompleted = (uid: string | null) => {
      if (completedRef.current) return
      completedRef.current = true
      if (uid) {
        try {
          localStorage.setItem(getSyncDoneKey(uid), '1')
        } catch {}
      }
      targetProgressRef.current = 100
      setStageIndex(2)
      setProgress(100)

      finishTimer = window.setTimeout(() => {
        if (cancelled) return
        setExiting(true)
        fadeTimer = window.setTimeout(() => {
          if (cancelled) return
          setVisible(false)
          setExiting(false)
        }, 320)
      }, 480)
    }

    const inspectPowerSyncStatus = () => {
      if (cancelled || completedRef.current) return
      const st = powersync.currentStatus
      const hasSynced = Boolean(st.hasSynced || st.lastSyncedAt)
      const fraction =
        typeof st.downloadProgress?.downloadedFraction === 'number' &&
        Number.isFinite(st.downloadProgress.downloadedFraction)
          ? Math.max(0, Math.min(1, st.downloadProgress.downloadedFraction))
          : null

      if (hasSynced) {
        markSyncCompleted(activeUidRef.current)
        return
      }

      if (fraction !== null && fraction > 0) {
        const mapped = Math.min(96, Math.round(18 + fraction * 78))
        if (mapped > targetProgressRef.current) {
          targetProgressRef.current = mapped
        }
        setStageIndex(mapped >= 92 ? 2 : 1)
      } else if (st.connected || st.dataFlowStatus?.downloading) {
        if (targetProgressRef.current < 26) {
          targetProgressRef.current = 26
        }
        setStageIndex(1)
      }
    }

    const checkNeedInitialSync = async () => {
      if (!navigator.onLine) return
      const { data } = await getSession().catch(() => ({ data: { session: null } }))
      const uid = data?.session?.user?.id ?? null
      if (!uid || cancelled) return

      activeUidRef.current = uid

      // Déjà synchronisé sur cet appareil pour ce compte → ne rien afficher
      try {
        if (localStorage.getItem(getSyncDoneKey(uid)) === '1') {
          return
        }
      } catch {}

      const st = powersync.currentStatus
      if (st.hasSynced || st.lastSyncedAt) {
        try {
          localStorage.setItem(getSyncDoneKey(uid), '1')
        } catch {}
        return
      }

      // Vérifie si SQLite contient déjà des dossiers (ex. appareil déjà synchronisé avant cette MAJ)
      try {
        const existing = await powersync.getOptional<{ c: number }>(
          'SELECT COUNT(*) as c FROM pelerins'
        )
        if (existing && Number(existing.c) > 0) {
          try {
            localStorage.setItem(getSyncDoneKey(uid), '1')
          } catch {}
          return
        }
      } catch {}

      if (cancelled) return

      completedRef.current = false
      startedAtRef.current = Date.now()
      targetProgressRef.current = 8
      setProgress(1)
      setStageIndex(0)
      setAllowSkip(false)
      setExiting(false)
      setVisible(true)

      removeStatusListener = powersync.registerListener({
        statusChanged: () => {
          inspectPowerSyncStatus()
        },
      })

      inspectPowerSyncStatus()

      // Progression douce et authentique vers la cible réelle PowerSync (jamais figée)
      smoothTimer = window.setInterval(() => {
        if (cancelled || completedRef.current) return
        const elapsed = Date.now() - startedAtRef.current

        // Avance progressive naturelle pendant la réception des lots initiaux si fraction absente
        if (targetProgressRef.current < 88) {
          const stNow = powersync.currentStatus
          const ceiling = stNow.connected ? 86 : 42
          const step = targetProgressRef.current < 35 ? 2.2 : targetProgressRef.current < 65 ? 1.1 : 0.45
          targetProgressRef.current = Math.min(ceiling, targetProgressRef.current + step)
        }

        setProgress((prev) => {
          const target = Math.min(99, Math.round(targetProgressRef.current))
          if (prev >= target) return prev
          const delta = Math.max(1, Math.ceil((target - prev) * 0.24))
          const next = Math.min(target, prev + delta)
          if (next >= 22 && stageIndex === 0) setStageIndex(1)
          return next
        })

        // Garde-fou : si compte vide / connexion très lente après 14 s, permettre de continuer
        if (elapsed >= 14000) {
          setAllowSkip(true)
        }
        // Si PowerSync est connecté depuis > 18 s sans blocage erreur (ex: nouvelle agence 0 donnée), conclure proprement
        if (elapsed >= 18000 && powersync.currentStatus.connected) {
          markSyncCompleted(activeUidRef.current)
        }
      }, 90)

      skipTimer = window.setTimeout(() => {
        if (!cancelled && !completedRef.current) setAllowSkip(true)
      }, 12000)
    }

    void checkNeedInitialSync()

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user?.id && pathname !== '/login') {
        void checkNeedInitialSync()
      } else if (event === 'SIGNED_OUT') {
        completedRef.current = false
        setVisible(false)
      }
    })

    return () => {
      cancelled = true
      removeStatusListener?.()
      authSub.subscription.unsubscribe()
      if (smoothTimer !== null) window.clearInterval(smoothTimer)
      if (finishTimer !== null) window.clearTimeout(finishTimer)
      if (fadeTimer !== null) window.clearTimeout(fadeTimer)
      if (skipTimer !== null) window.clearTimeout(skipTimer)
    }
  }, [pathname])

  if (!visible) return null

  const clamped = Math.max(1, Math.min(100, Math.round(progress)))
  const isDone = clamped >= 100

  const statusText = isDone
    ? 'Données synchronisées — Ouverture de votre espace'
    : clamped < 22
    ? 'Connexion sécurisée au serveur…'
    : clamped < 65
    ? 'Téléchargement de vos pèlerins et dossiers…'
    : 'Synchronisation de la comptabilité et des hôtels…'

  const milestones = [
    { label: 'Connexion', done: clamped >= 20 },
    { label: 'Synchronisation', done: clamped >= 85 },
    { label: 'Prêt', done: isDone },
  ]

  return (
    <div
      className={`fixed inset-0 z-[9997] flex items-center justify-center px-5 bg-[#F8FAFC] dark:bg-[#0E1014] transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-[420px] bg-white dark:bg-[#161920] border border-slate-200/90 dark:border-[#252A36] rounded-3xl p-6 sm:p-7 shadow-sm space-y-6">
        {/* En-tête sobre */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA]">
              <ShieldCheck size={14} />
              <span>Première synchronisation</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-950 dark:text-[#F1F5F9] tracking-tight mt-1">
              Préparation de vos données
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-[#9AA3B2] mt-1 leading-relaxed">
              {statusText}
            </p>
          </div>

          <div className="text-right shrink-0">
            <span className="text-3xl font-black tabular-nums tracking-tight text-slate-950 dark:text-[#F1F5F9] leading-none">
              {clamped}
              <span className="text-sm font-bold text-[#2563EB] dark:text-[#60A5FA] ml-0.5">%</span>
            </span>
          </div>
        </div>

        {/* Barre de progression signature avec icône Kaaba glissant au bout de la barre */}
        <div className="pt-4 pb-2">
          <div className="relative h-2.5 w-full rounded-full bg-slate-200/85 dark:bg-[#222631]">
            {/* Remplissage bleu signature */}
            <div
              className="h-full rounded-full bg-[#2563EB] transition-[width] duration-150 ease-out"
              style={{ width: `${clamped}%` }}
            />

            {/* Bout de barre : emblème Kaaba architectural animé */}
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-[left] duration-150 ease-out"
              style={{ left: `clamp(18px, ${clamped}%, calc(100% - 18px))` }}
            >
              <div className={isDone ? '' : 'ap-kaaba-glide'}>
                <MiniKaabaEmblem complete={isDone} />
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-[10.5px] font-bold text-slate-400 dark:text-[#6F7889] tabular-nums">
            <span>1%</span>
            <span>Stockage local sécurisé</span>
            <span>100%</span>
          </div>
        </div>

        {/* 3 jalons sobres */}
        <div className="grid grid-cols-3 gap-2 pt-1">
          {milestones.map((m, idx) => {
            const active = stageIndex === idx && !m.done
            return (
              <div
                key={m.label}
                className={`px-2.5 py-2 rounded-xl border text-center text-[11px] font-bold transition-colors ${
                  m.done
                    ? 'bg-blue-50/80 dark:bg-[#2563EB]/15 border-blue-200/80 dark:border-[#2563EB]/35 text-[#2563EB] dark:text-[#60A5FA]'
                    : active
                    ? 'bg-slate-50 dark:bg-[#1E222B] border-slate-300 dark:border-[#323846] text-slate-800 dark:text-[#E2E8F0]'
                    : 'bg-slate-50/50 dark:bg-[#13161C] border-slate-200/60 dark:border-[#20242E] text-slate-400 dark:text-[#646D7E]'
                }`}
              >
                {m.label}
              </div>
            )
          })}
        </div>

        {/* Option de secours discrète uniquement si réseau très lent */}
        {allowSkip && !isDone && (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => {
                setVisible(false)
              }}
              className="text-xs font-bold text-slate-500 dark:text-[#9AA3B2] hover:text-slate-800 dark:hover:text-white underline cursor-pointer transition"
            >
              Continuer pendant la synchronisation en arrière-plan
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
