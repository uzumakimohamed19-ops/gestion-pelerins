'use client'

import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  AlertCircle,
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  Loader2,
  PackageCheck,
  ShieldCheck,
} from 'lucide-react'
import {
  APP_DEV_NAME,
  APP_DEV_ROLE,
  APP_RELEASE_CODENAME,
  APP_RELEASE_HIGHLIGHTS,
  APP_RELEASE_VERSION,
} from '@/lib/appChangelog'
import { hapticError, hapticImpact, hapticSuccess } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'
import {
  downloadAndInstallAndroidApk,
  getNativeAppVersion,
  installCachedAndroidApk,
  type ApkDownloadProgressEvent,
} from '@/lib/nativeBridge'

type VersionData = {
  buildTime: number
  commit: string
}

type MobileReleaseManifest = {
  versionName: string
  versionCode: number
  mandatory?: boolean
  androidApkUrl?: string
  iosStoreUrl?: string
  releaseNotes?: string[]
}

const SEEN_RELEASE_KEY = 'agencepro_seen_release_version'
const DISMISSED_NATIVE_RELEASE_KEY = 'agencepro_dismissed_native_release'
const REMOTE_PRODUCTION_ORIGIN = 'https://gestion-pelerins.vercel.app'

function formatBytesMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 Mo'
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
}

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0)
    if (diff !== 0) return diff
  }
  return 0
}

export default function AppUpdateBanner() {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [nativeRelease, setNativeRelease] = useState<MobileReleaseManifest | null>(null)
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateStep, setUpdateStep] = useState<string>('')
  const [incomingCommit, setIncomingCommit] = useState<string | null>(null)
  const [activeCommit, setActiveCommit] = useState<string | null>(null)

  // Suivi en direct du téléchargement APK in-app (Android)
  const [apkProgress, setApkProgress] = useState<ApkDownloadProgressEvent | null>(null)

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

  // Écoute des événements de progression du téléchargeur natif Android
  useEffect(() => {
    if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) return

    const onApkProgress = (e: Event) => {
      const detail = (e as CustomEvent<ApkDownloadProgressEvent>).detail
      if (!detail) return
      setApkProgress(detail)
      if (detail.status === 'installing') {
        hapticSuccess()
      } else if (detail.status === 'error') {
        hapticError()
      }
    }

    window.addEventListener('agencepro:apk-download-progress', onApkProgress)
    return () => window.removeEventListener('agencepro:apk-download-progress', onApkProgress)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const checkVersion = async (manualTrigger = false) => {
      try {
        const isNative = Capacitor.isNativePlatform()
        if (isNative) {
          const platform = Capacitor.getPlatform()
          const res = await fetch(
            `${REMOTE_PRODUCTION_ORIGIN}/mobile-release.json?t=${Date.now()}`,
            { cache: 'no-store', mode: 'cors' }
          ).catch(() => null)

          if (!res?.ok) {
            if (manualTrigger) nativeToast('Impossible de vérifier la mise à jour (hors-ligne)', 'error')
            return
          }
          const remote: MobileReleaseManifest = await res.json()
          if (!remote?.versionName) {
            if (manualTrigger) nativeToast(`Application à jour (v${APP_RELEASE_VERSION})`, 'success')
            return
          }

          if (platform === 'android') {
            if (!remote.androidApkUrl || !remote.androidApkUrl.startsWith('https://')) {
              if (manualTrigger) nativeToast(`Application à jour (v${APP_RELEASE_VERSION})`, 'success')
              return
            }
            const localInfo = getNativeAppVersion()
            const isNewer = localInfo
              ? Number(remote.versionCode || 0) > localInfo.versionCode ||
                compareSemver(remote.versionName, localInfo.versionName) > 0
              : compareSemver(remote.versionName, APP_RELEASE_VERSION) > 0

            if (isNewer) {
              const releaseKey = `${remote.versionName}-${remote.versionCode}`
              const dismissed = localStorage.getItem(DISMISSED_NATIVE_RELEASE_KEY)
              if (manualTrigger || remote.mandatory || dismissed !== releaseKey) {
                setApkProgress(null)
                setNativeRelease(remote)
                setUpdateAvailable(true)
                setWhatsNewOpen(false)
              }
            } else if (manualTrigger) {
              nativeToast(`Votre application est à jour (v${localInfo?.versionName || APP_RELEASE_VERSION})`, 'success')
            }
          } else if (platform === 'ios') {
            if (!remote.iosStoreUrl || !remote.iosStoreUrl.startsWith('https://')) {
              if (manualTrigger) nativeToast(`Application à jour (v${APP_RELEASE_VERSION})`, 'success')
              return
            }
            const isNewer = compareSemver(remote.versionName, APP_RELEASE_VERSION) > 0
            if (isNewer) {
              const releaseKey = `${remote.versionName}-${remote.versionCode}`
              const dismissed = localStorage.getItem(DISMISSED_NATIVE_RELEASE_KEY)
              if (manualTrigger || remote.mandatory || dismissed !== releaseKey) {
                setNativeRelease(remote)
                setUpdateAvailable(true)
                setWhatsNewOpen(false)
              }
            } else if (manualTrigger) {
              nativeToast(`Votre application est à jour (v${APP_RELEASE_VERSION})`, 'success')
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
              setNativeRelease(null)
              setUpdateAvailable(true)
              setWhatsNewOpen(false)
            } else if (manualTrigger) {
              nativeToast(`Votre application est à jour (v${APP_RELEASE_VERSION})`, 'success')
            }
          }
        }
      } catch {
        if (manualTrigger) nativeToast('Vérification impossible hors connexion', 'error')
      }
    }

    void checkVersion(false)

    // Intervalle allégé (2 min) + contrôle instantané au retour sur l'appli + demande manuelle
    const interval = setInterval(() => void checkVersion(false), 120000)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkVersion(false)
    }
    const onManualCheck = () => {
      void checkVersion(true)
    }
    const onOpenWhatsNew = () => {
      setWhatsNewOpen(true)
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('agencepro:check-update', onManualCheck)
    window.addEventListener('agencepro:open-whats-new', onOpenWhatsNew)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('agencepro:check-update', onManualCheck)
      window.removeEventListener('agencepro:open-whats-new', onOpenWhatsNew)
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
      if (nativeRelease) {
        localStorage.setItem(
          DISMISSED_NATIVE_RELEASE_KEY,
          `${nativeRelease.versionName}-${nativeRelease.versionCode}`
        )
      }
    } catch {}
    setApkProgress(null)
    setUpdateAvailable(false)
  }

  const handleStartNativeDownload = () => {
    if (!nativeRelease) return
    const platform = Capacitor.getPlatform()

    if (platform === 'android' && nativeRelease.androidApkUrl) {
      hapticImpact('medium')
      setApkProgress({
        status: 'downloading',
        percent: 0,
        loadedBytes: 0,
        totalBytes: 0,
        message: 'Connexion au serveur…',
      })
      const started = downloadAndInstallAndroidApk(nativeRelease.androidApkUrl)
      if (!started) {
        // Repli navigateur si le pont natif n'est pas présent (ancien APK)
        window.open(nativeRelease.androidApkUrl, '_blank', 'noopener,noreferrer')
      }
      return
    }

    if (platform === 'ios' && nativeRelease.iosStoreUrl) {
      hapticImpact('medium')
      window.open(nativeRelease.iosStoreUrl, '_blank', 'noopener,noreferrer')
      if (!nativeRelease.mandatory) {
        setUpdateAvailable(false)
      }
    }
  }

  const handleInstallCachedApk = () => {
    hapticImpact('medium')
    installCachedAndroidApk()
  }

  const handleApplyUpdate = async () => {
    if (nativeRelease) {
      if (apkProgress?.status === 'needs_permission') {
        handleInstallCachedApk()
      } else {
        handleStartNativeDownload()
      }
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
  const isNativeUpdate = Boolean(nativeRelease)
  const isAndroidNative = isNativeUpdate && Capacitor.getPlatform() === 'android'
  const isDownloading = apkProgress?.status === 'downloading'
  const needsInstallPermission = apkProgress?.status === 'needs_permission'
  const hasDownloadError = apkProgress?.status === 'error'
  const displayVersion = isNativeUpdate && nativeRelease ? nativeRelease.versionName : APP_RELEASE_VERSION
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
                {isNativeUpdate ? 'Mise à jour application' : APP_RELEASE_CODENAME}
              </span>
            </div>

            <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[10.5px] font-bold tracking-tight">
              v{displayVersion}
            </span>
          </div>

          <h2 className="text-[22px] font-black text-slate-950 tracking-tight leading-[1.15]">
            {isMandatoryUpdate
              ? isNativeUpdate
                ? 'Nouvelle version disponible'
                : 'Mise à jour prête'
              : 'Quoi de neuf ?'}
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-1.5 leading-relaxed">
            {isMandatoryUpdate
              ? isAndroidNative
                ? 'Téléchargez et installez la nouvelle version directement depuis l’application. Vos données locales restent 100 % intactes.'
                : isNativeUpdate
                  ? 'Une nouvelle version d’Agence Pro est disponible. Mettez à jour votre application pour profiter des dernières améliorations.'
                  : 'Installez cette version pour profiter des dernières optimisations. Vos dossiers locaux restent intacts.'
              : 'Voici les améliorations apportées à votre espace de gestion sur cette version.'}
          </p>
        </div>

        {/* Liste des nouveautés */}
        <div className="flex-1 overflow-y-auto px-6 py-2 divide-y divide-slate-100">
          {isNativeUpdate && nativeRelease?.releaseNotes && nativeRelease.releaseNotes.length > 0
            ? nativeRelease.releaseNotes.map((note, idx) => (
                <div key={idx} className="py-3.5 flex items-start gap-3.5">
                  <span className="font-mono text-[11px] font-black text-blue-600/80 pt-0.5 w-5 shrink-0 tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <p className="text-[12.5px] font-semibold text-slate-700 leading-relaxed flex-1">
                    {note}
                  </p>
                </div>
              ))
            : APP_RELEASE_HIGHLIGHTS.map((item, idx) => (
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

        {/* Barre de progression in-app (Android APK) */}
        {isAndroidNative && apkProgress && (
          <div className="px-6 py-3 border-t border-slate-100 bg-slate-50/80 space-y-2 shrink-0">
            {hasDownloadError ? (
              <div className="flex items-start gap-2 text-xs font-bold text-rose-600">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{apkProgress.message || 'Échec du téléchargement.'}</span>
              </div>
            ) : needsInstallPermission ? (
              <div className="flex items-start gap-2 text-xs font-bold text-blue-700">
                <PackageCheck size={15} className="shrink-0 mt-0.5" />
                <span>
                  APK téléchargé ({formatBytesMb(apkProgress.totalBytes)}). Activez l’autorisation
                  d’installation puis touchez <strong>Lancer l’installation</strong>.
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-700 truncate">
                    {apkProgress.message || 'Téléchargement…'}
                  </span>
                  <span className="font-mono font-black text-blue-600 tabular-nums shrink-0 ml-2">
                    {apkProgress.totalBytes > 0
                      ? `${formatBytesMb(apkProgress.loadedBytes)} / ${formatBytesMb(apkProgress.totalBytes)} • ${apkProgress.percent}%`
                      : apkProgress.loadedBytes > 0
                        ? formatBytesMb(apkProgress.loadedBytes)
                        : `${apkProgress.percent}%`}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-[width] duration-150"
                    style={{ width: `${Math.max(4, Math.min(100, apkProgress.percent))}%` }}
                  />
                </div>
              </>
            )}
          </div>
        )}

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
              {isMandatoryUpdate && !isNativeUpdate && activeShort && commitShort && (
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
                disabled={updating || isDownloading}
                className="w-full h-12 px-4 bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white font-black text-xs uppercase tracking-wider rounded-2xl transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {updating ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span className="truncate">{updateStep || 'Installation…'}</span>
                  </>
                ) : isDownloading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Téléchargement ({apkProgress?.percent ?? 0}%)…</span>
                  </>
                ) : needsInstallPermission ? (
                  <>
                    <PackageCheck size={15} />
                    <span>Lancer l’installation</span>
                  </>
                ) : hasDownloadError ? (
                  <>
                    <Download size={15} />
                    <span>Réessayer le téléchargement</span>
                  </>
                ) : isAndroidNative ? (
                  <>
                    <Download size={15} />
                    <span>Télécharger et installer</span>
                  </>
                ) : isNativeUpdate ? (
                  <>
                    <span>Mettre à jour</span>
                    <ExternalLink size={15} />
                  </>
                ) : (
                  <>
                    <span>Installer la mise à jour</span>
                    <ArrowRight size={15} />
                  </>
                )}
              </button>

              {isNativeUpdate && !nativeRelease?.mandatory && !isDownloading && (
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
