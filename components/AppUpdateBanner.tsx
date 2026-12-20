'use client'

import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  Building2,
  Check,
  DatabaseZap,
  Download,
  FileText,
  GitCommitHorizontal,
  Loader2,
  Radio,
  Smartphone,
  Sparkles,
  Zap,
  ZoomIn,
} from 'lucide-react'
import {
  APP_RELEASE_DATE,
  APP_RELEASE_HIGHLIGHTS,
  APP_RELEASE_TITLE,
  APP_RELEASE_VERSION,
  type ChangelogIconKey,
} from '@/lib/appChangelog'
import { hapticImpact, hapticSuccess } from '@/lib/nativeHaptics'

type VersionData = {
  buildTime: number
  commit: string
}

const SEEN_RELEASE_KEY = 'agencepro_seen_release_version'

function renderFeatureIcon(icon: ChangelogIconKey) {
  switch (icon) {
    case 'smartphone':
      return <Smartphone size={16} />
    case 'download':
      return <Download size={16} />
    case 'file':
      return <FileText size={16} />
    case 'zoom':
      return <ZoomIn size={16} />
    case 'zap':
      return <Zap size={16} />
    default:
      return <Sparkles size={16} />
  }
}

export default function AppUpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateStep, setUpdateStep] = useState<string>('')
  const [incomingCommit, setIncomingCommit] = useState<string | null>(null)
  const [activeCommit, setActiveCommit] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    // 1. Afficher une seule fois l'écran "Nouveautés de cette version" après une mise à jour
    try {
      const seenVersion = localStorage.getItem(SEEN_RELEASE_KEY)
      if (seenVersion !== APP_RELEASE_VERSION) {
        const timer = window.setTimeout(() => {
          setWhatsNewOpen(true)
        }, 1200)
        return () => window.clearTimeout(timer)
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const checkVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' },
        })

        if (res.ok) {
          const data: VersionData = await res.json()
          const storedCommit = localStorage.getItem('app_build_commit')

          if (!storedCommit) {
            localStorage.setItem('app_build_commit', data.commit)
            setActiveCommit(data.commit)
          } else {
            setActiveCommit(storedCommit)
            if (storedCommit !== data.commit) {
              setIncomingCommit(data.commit)
              setUpdateAvailable(true)
              setWhatsNewOpen(false)
            }
          }
        }
      } catch {
        // Mode offline
      }
    }

    void checkVersion()

    const interval = setInterval(checkVersion, 30000)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkVersion()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  // Verrouillage du scroll pendant l'écran de mise à jour ou "Nouveautés"
  useEffect(() => {
    if (!updateAvailable && !whatsNewOpen) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const trapKey = (e: KeyboardEvent) => {
      if (updateAvailable && (e.key === 'Escape' || e.key === 'Tab')) e.preventDefault()
    }

    window.addEventListener('keydown', trapKey, true)

    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', trapKey, true)
    }
  }, [updateAvailable, whatsNewOpen])

  const handleApplyUpdate = async () => {
    if (updating) return
    hapticImpact('medium')
    setUpdating(true)

    try {
      // Marquer la version comme vue une fois l'installation lancée (l'utilisateur vient de lire les nouveautés)
      try {
        localStorage.setItem(SEEN_RELEASE_KEY, APP_RELEASE_VERSION)
      } catch {}

      setUpdateStep('Écriture du nouveau descripteur...')
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
      if (res.ok) {
        const data: VersionData = await res.json()
        localStorage.setItem('app_build_commit', data.commit)
      }

      setUpdateStep('Purge des Service Workers PWA...')
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations()
        for (const reg of registrations) {
          await reg.unregister()
        }
      }

      setUpdateStep('Nettoyage du CacheStorage...')
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        for (const name of cacheNames) {
          await caches.delete(name)
        }
      }

      setUpdateStep('Redémarrage de l’application...')
      await new Promise((r) => setTimeout(r, 600))
      window.location.reload()
    } catch {
      window.location.reload()
    }
  }

  const handleDismissWhatsNew = () => {
    hapticSuccess()
    try {
      localStorage.setItem(SEEN_RELEASE_KEY, APP_RELEASE_VERSION)
    } catch {}
    setWhatsNewOpen(false)
  }

  if (!updateAvailable && !whatsNewOpen) return null

  const isMandatoryUpdate = updateAvailable
  const commitShort = incomingCommit ? incomingCommit.slice(0, 7) : `v${APP_RELEASE_VERSION}`
  const activeShort = activeCommit ? activeCommit.slice(0, 7) : `v${APP_RELEASE_VERSION}`

  return (
    <div
      data-status-bar-color="#000000"
      className="fixed inset-0 z-[999999] bg-[#000000]/90 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-6 select-none animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-md bg-[#121214] border-t sm:border border-[#2C2C2E] rounded-t-[2rem] sm:rounded-3xl shadow-[0_24px_60px_rgba(0,0,0,0.9)] overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]">
        {/* Poignée mobile */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-11 h-1.5 rounded-full bg-[#38383A]" />
        </div>

        {/* En-tête fixe style mise à jour smartphone */}
        <div className="px-6 pt-4 sm:pt-6 pb-4 border-b border-[#242426] shrink-0 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="text-[10px] font-mono tracking-widest text-[#8E8E93] uppercase font-bold">
                {isMandatoryUpdate ? 'Mise à jour système' : APP_RELEASE_DATE}
              </span>
            </div>

            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1C1C1E] border border-[#2C2C2E] text-[10px] font-mono text-[#D1D1D6]">
              <GitCommitHorizontal size={12} className="text-[#34C759]" />
              <span>v{APP_RELEASE_VERSION}</span>
              {isMandatoryUpdate && incomingCommit && (
                <span className="text-[#636366]">• {commitShort}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 border border-white/15 text-white flex items-center justify-center shrink-0 shadow-lg shadow-blue-600/20">
              <Building2 size={22} />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-black text-[#F5F5F7] tracking-tight leading-snug">
                {isMandatoryUpdate ? 'Nouvelle mise à jour disponible' : 'Nouveautés Agence Pro'}
              </h2>
              <p className="text-xs text-[#A1A1AA] font-semibold mt-0.5 truncate">
                {APP_RELEASE_TITLE}
              </p>
            </div>
          </div>
        </div>

        {/* Liste scrollable des changements et améliorations */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3.5">
          <p className="text-[10px] font-black uppercase tracking-widest text-[#8E8E93]">
            Ce qui change dans cette version ({APP_RELEASE_HIGHLIGHTS.length} améliorations)
          </p>

          <div className="space-y-2.5">
            {APP_RELEASE_HIGHLIGHTS.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-[#1C1C1E] border border-[#2C2C2E] flex items-start gap-3"
              >
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${item.accentClass}`}
                >
                  {renderFeatureIcon(item.icon)}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-black text-[#F5F5F7] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-[#A1A1AA] leading-relaxed mt-1">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Cartouche d'informations techniques */}
          {isMandatoryUpdate && (
            <div className="p-3 rounded-2xl bg-[#18181B] border border-[#27272A] space-y-2 text-xs">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#8E8E93] flex items-center gap-1.5">
                  <Radio size={12} className="text-emerald-500" />
                  Version installée
                </span>
                <span className="font-mono text-[#71717A]">{activeShort}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-[#27272A]">
                <span className="text-[#8E8E93] flex items-center gap-1.5">
                  <DatabaseZap size={12} className="text-blue-400" />
                  Données locales & hors-ligne
                </span>
                <span className="font-semibold text-emerald-400 flex items-center gap-1">
                  <Check size={11} /> 100 % préservées
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Action principale collée en bas avec safe-area */}
        <div
          className="px-6 pt-3.5 border-t border-[#242426] bg-[#121214] space-y-2 shrink-0"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          {isMandatoryUpdate ? (
            <>
              <button
                type="button"
                onClick={handleApplyUpdate}
                disabled={updating}
                className="w-full py-3.5 px-4 bg-[#FFFFFF] hover:bg-[#E5E5EA] active:scale-[0.98] text-[#000000] font-black text-xs uppercase tracking-wider rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {updating ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span className="truncate">{updateStep || 'Mise à niveau…'}</span>
                  </>
                ) : (
                  <>
                    <span>Installer la mise à jour</span>
                    <ArrowUpRight size={15} />
                  </>
                )}
              </button>
              <p className="text-[10px] text-center text-[#71717A] font-medium">
                Purge automatique du cache &amp; redémarrage rapide — vos données restent intactes
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={handleDismissWhatsNew}
              className="w-full py-3.5 px-4 bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-black text-xs uppercase tracking-wider rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-blue-600/25"
            >
              <Check size={15} strokeWidth={3} />
              <span>Continuer vers l’application</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
