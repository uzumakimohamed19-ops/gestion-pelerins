'use client'

import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { ArrowRight, Check, ExternalLink, Loader2, ShieldCheck } from 'lucide-react'
import {
  APP_DEV_NAME,
  APP_DEV_ROLE,
  APP_RELEASE_CODENAME,
  APP_RELEASE_HIGHLIGHTS,
  APP_RELEASE_VERSION,
} from '@/lib/appChangelog'
import { hapticImpact, hapticSuccess } from '@/lib/nativeHaptics'

type VersionData = {
  buildTime: number
  commit: string
}

const SEEN_RELEASE_KEY = 'agencepro_seen_release_version'
const DISMISSED_NATIVE_BUILD_KEY = 'agencepro_dismissed_native_build'
const REMOTE_PRODUCTION_ORIGIN = 'https://gestion-pelerins.vercel.app'

export default function AppUpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [isNativeStoreUpdate, setIsNativeStoreUpdate] = useState(false)
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateStep, setUpdateStep] = useState<string>('')
  const [incomingCommit, setIncomingCommit] = useState<string | null>(null)
  const [activeCommit, setActiveCommit] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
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
        const isNative = Capacitor.isNativePlatform()
        if (isNative) {
          // Mode APK / iOS natif : comparer le bundle embarqué (/version.json)
          // avec la dernière version déployée sur Vercel.
          const [localRes, remoteRes] = await Promise.all([
            fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
            fetch(`${REMOTE_PRODUCTION_ORIGIN}/version.json?t=${Date.now()}`, {
              cache: 'no-store',
              mode: 'cors',
            }).catch(() => null),
          ])

          if (!localRes?.ok || !remoteRes?.ok) return
          const localData: VersionData = await localRes.json()
          const remoteData: VersionData = await remoteRes.json()

          setActiveCommit(localData.commit)

          // Une mise à jour APK/app est disponible si le build serveur est plus récent d'au moins 2 minutes
          const isNewerRemote =
            Boolean(remoteData.commit && localData.commit && remoteData.commit !== localData.commit) &&
            Number(remoteData.buildTime || 0) > Number(localData.buildTime || 0) + 120000

          if (isNewerRemote) {
            const dismissed = localStorage.getItem(DISMISSED_NATIVE_BUILD_KEY)
            if (dismissed !== remoteData.commit) {
              setIncomingCommit(remoteData.commit)
              setIsNativeStoreUpdate(true)
              setUpdateAvailable(true)
              setWhatsNewOpen(false)
            }
          }
          return
        }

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
              setIsNativeStoreUpdate(false)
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

    // Intervalle allégé (2 min) + contrôle instantané au retour sur l'appli
    const interval = setInterval(checkVersion, 120000)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkVersion()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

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

  const handleDismissNativeUpdate = () => {
    hapticImpact('light')
    try {
      if (incomingCommit) {
        localStorage.setItem(DISMISSED_NATIVE_BUILD_KEY, incomingCommit)
      }
    } catch {}
    setUpdateAvailable(false)
  }

  const handleOpenNativeUpdateLink = () => {
    hapticImpact('medium')
    try {
      if (incomingCommit) {
        localStorage.setItem(DISMISSED_NATIVE_BUILD_KEY, incomingCommit)
      }
    } catch {}
    window.open(REMOTE_PRODUCTION_ORIGIN, '_blank', 'noopener,noreferrer')
    setUpdateAvailable(false)
  }

  const handleApplyUpdate = async () => {
    if (isNativeStoreUpdate) {
      handleOpenNativeUpdateLink()
      return
    }
    if (updating) return
    hapticImpact('medium')
    setUpdating(true)

    try {
      try {
        localStorage.setItem(SEEN_RELEASE_KEY, APP_RELEASE_VERSION)
      } catch {}

      setUpdateStep('Préparation de la mise à jour…')
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
      if (res.ok) {
        const data: VersionData = await res.json()
        localStorage.setItem('app_build_commit', data.commit)
      }

      setUpdateStep('Actualisation des modules…')
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations()
        for (const reg of registrations) {
          await reg.unregister()
        }
      }

      setUpdateStep('Nettoyage du cache…')
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        for (const name of cacheNames) {
          await caches.delete(name)
        }
      }

      setUpdateStep('Ouverture de la nouvelle version…')
      await new Promise((r) => setTimeout(r, 450))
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
  const commitShort = incomingCommit ? incomingCommit.slice(0, 7) : null
  const activeShort = activeCommit ? activeCommit.slice(0, 7) : null

  return (
    <div
      className="fixed inset-0 z-[999999] bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 select-none animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-[440px] bg-white rounded-t-[2rem] sm:rounded-[1.75rem] shadow-[0_28px_70px_-16px_rgba(15,23,42,0.38)] border border-slate-200/90 overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[88vh]">
        {/* Liseré identitaire fin desktop uniquement (jamais affiché sur mobile) */}
        <div className="hidden sm:flex h-[3px] w-full shrink-0">
          <div className="flex-1 bg-[#14B53A]" />
          <div className="flex-1 bg-[#FCD116]" />
          <div className="flex-1 bg-[#CE1126]" />
        </div>

        {/* Poignée mobile discrète */}
        <div className="sm:hidden flex justify-center pt-2.5 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200" />
        </div>

        {/* En-tête éditorial clair & architectural */}
        <div className="px-6 pt-4 sm:pt-6 pb-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="inline-flex items-center gap-2">
              <span className="text-[11px] font-black tracking-[0.14em] uppercase text-blue-600">
                Agence Pro
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-[11px] font-bold text-slate-400">
                {APP_RELEASE_CODENAME}
              </span>
            </div>

            <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[10.5px] font-bold tracking-tight">
              v{APP_RELEASE_VERSION}
            </span>
          </div>

          <h2 className="text-[22px] font-black text-slate-950 tracking-tight leading-[1.15]">
            {isMandatoryUpdate
              ? isNativeStoreUpdate
                ? 'Nouvelle version disponible'
                : 'Mise à jour prête'
              : 'Quoi de neuf ?'}
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1.5 leading-relaxed">
            {isMandatoryUpdate
              ? isNativeStoreUpdate
                ? 'Une version plus récente d’Agence Pro est en ligne. Mettez à jour votre application mobile pour profiter des dernières améliorations.'
                : 'Installez cette version pour profiter des dernières optimisations. Vos dossiers locaux restent intacts.'
              : 'Voici les améliorations apportées à votre espace de gestion sur cette version.'}
          </p>
        </div>

        {/* Liste numérotée épurée (style release notes natives, zéro icône néon) */}
        <div className="flex-1 overflow-y-auto px-6 py-2 divide-y divide-slate-100">
          {APP_RELEASE_HIGHLIGHTS.map((item, idx) => (
            <div key={item.id} className="py-3.5 flex items-start gap-3.5">
              <span className="font-mono text-[11px] font-black text-blue-600/80 pt-0.5 w-5 shrink-0 tabular-nums">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-[13px] font-extrabold text-slate-900 leading-snug">
                    {item.title}
                  </h3>
                  <span className="text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                    {item.tag}
                  </span>
                </div>
                <p className="text-[11.5px] text-slate-500 leading-relaxed mt-1">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Pied de page : Signature Développeur + Action principale */}
        <div
          className="px-6 pt-3.5 border-t border-slate-100 bg-slate-50/70 space-y-3.5 shrink-0"
          style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
        >
          {/* Signature officielle Mohamed Koné */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white font-black text-[11px] tracking-tighter flex items-center justify-center shrink-0">
                MK
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-[11.5px] font-black text-slate-900 truncate">
                  {APP_DEV_NAME}
                </p>
                <p className="text-[10px] font-semibold text-slate-500 truncate">
                  {APP_DEV_ROLE}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
                <ShieldCheck size={11} />
                Données préservées
              </span>
              {isMandatoryUpdate && activeShort && commitShort && (
                <p className="text-[9.5px] font-mono text-slate-400 mt-0.5">
                  {activeShort} → {commitShort}
                </p>
              )}
            </div>
          </div>

          {/* Bouton principal net */}
          {isMandatoryUpdate ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleApplyUpdate}
                disabled={updating}
                className="w-full h-12 px-4 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-black text-xs uppercase tracking-wider rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {updating ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span className="truncate">{updateStep || 'Installation…'}</span>
                  </>
                ) : isNativeStoreUpdate ? (
                  <>
                    <span>Ouvrir la nouvelle version</span>
                    <ExternalLink size={15} />
                  </>
                ) : (
                  <>
                    <span>Installer la mise à jour</span>
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
              {isNativeStoreUpdate && (
                <button
                  type="button"
                  onClick={handleDismissNativeUpdate}
                  className="w-full h-10 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold active:scale-[0.99] transition cursor-pointer"
                >
                  Plus tard
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDismissWhatsNew}
              className="w-full h-12 px-4 bg-slate-950 hover:bg-slate-900 active:scale-[0.99] text-white font-black text-xs uppercase tracking-wider rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Check size={15} strokeWidth={2.75} />
              <span>Continuer</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
