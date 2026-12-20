'use client'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const IOS_DISMISS_KEY = 'agencepro_ios_install_dismissed_at'

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  )
}

export default function PwaInstaller() {
  const { t } = useTranslation()
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showPopUp, setShowPopUp] = useState(false)
  const [showIosGuide, setShowIosGuide] = useState(false)

  useEffect(() => {
    const isTauri =
      window.location.protocol.startsWith('tauri') ||
      window.location.hostname === 'tauri.localhost' ||
      '__TAURI_INTERNALS__' in window ||
      '__TAURI__' in window

    if ('serviceWorker' in navigator) {
      if (isTauri) {
        void navigator.serviceWorker.getRegistrations().then((registrations) => {
          registrations.forEach((registration) => void registration.unregister())
        })
      } else {
        void navigator.serviceWorker
          .register('/sw.js', { scope: '/' })
          .then((reg) => {
            const warmRoutes = () => {
              if (!navigator.onLine) return
              try {
                if (sessionStorage.getItem('ap_sw_warmed') === '1') return
                sessionStorage.setItem('ap_sw_warmed', '1')
              } catch {}
              const sw = reg.active || navigator.serviceWorker.controller
              if (!sw) return
              sw.postMessage({
                type: 'PRECACHE_ROUTES',
                routes: [
                  '/',
                  '/profile-selection',
                  '/hajj/dashboard',
                  '/hajj/liste-pelerins',
                  '/hajj/ajouter-pelerin',
                  '/hajj/comptabilite',
                  '/agence/dashboard',
                ],
              })
            }
            if (typeof window.requestIdleCallback === 'function') {
              window.requestIdleCallback(warmRoutes, { timeout: 8000 })
            } else {
              globalThis.setTimeout(warmRoutes, 8000)
            }
          })
          .catch(() => {})
      }
    }

    if (isTauri || Capacitor.isNativePlatform() || isStandaloneMode()) return

    // Guide d'installation intelligent dédié iOS Safari (qui ne déclenche pas beforeinstallprompt)
    const ua = navigator.userAgent || ''
    const isIosSafari =
      /iPhone|iPad|iPod/i.test(ua) &&
      /Safari/i.test(ua) &&
      !/CriOS|FxiOS|OPiOS|EdgiOS/i.test(ua)

    let iosTimer: number | null = null
    if (isIosSafari) {
      try {
        const dismissedAt = Number(localStorage.getItem(IOS_DISMISS_KEY) || 0)
        const sevenDays = 7 * 24 * 60 * 60 * 1000
        if (!dismissedAt || Date.now() - dismissedAt > sevenDays) {
          iosTimer = window.setTimeout(() => setShowIosGuide(true), 4500)
        }
      } catch {}
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      window.setTimeout(() => {
        setShowPopUp(true)
      }, 3000)
    }

    const handleInstalled = () => {
      setDeferredPrompt(null)
      setShowPopUp(false)
      setShowIosGuide(false)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleInstalled)

    return () => {
      if (iosTimer !== null) window.clearTimeout(iosTimer)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleInstalled)
    }
  }, [])

  const handleInstallClick = async () => {
    if (!deferredPrompt) return
    hapticImpact('light')
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    if (outcome === 'accepted') setDeferredPrompt(null)
    setShowPopUp(false)
  }

  const dismissIosGuide = () => {
    hapticTap()
    setShowIosGuide(false)
    try {
      localStorage.setItem(IOS_DISMISS_KEY, String(Date.now()))
    } catch {}
  }

  return (
    <>
      {/* 1. Pop-up Android / Desktop 1-clic */}
      {showPopUp && (
        <div
          className="fixed left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-[9999] animate-in slide-in-from-bottom duration-300"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        >
          <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-2xl border border-slate-800 flex items-start gap-4 relative">
            <div className="p-3 bg-slate-800 rounded-xl shrink-0 text-indigo-400 border border-slate-700">
              <Smartphone size={24} />
            </div>
            <div className="flex-1 min-w-0 pr-4">
              <h3 className="text-sm font-bold tracking-tight">{t('pwa.title')}</h3>
              <p className="text-xs text-slate-400 mt-1">{t('pwa.description')}</p>
              <div className="flex gap-2 mt-3">
                <button
                  onClick={handleInstallClick}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} /> {t('common.install')}
                </button>
                <button
                  onClick={() => {
                    hapticTap()
                    setShowPopUp(false)
                  }}
                  className="px-3 py-2 bg-slate-800 text-slate-300 text-xs font-medium rounded-lg cursor-pointer"
                >
                  {t('common.later')}
                </button>
              </div>
            </div>
            <button
              onClick={() => setShowPopUp(false)}
              className="absolute top-3 right-3 p-1 text-slate-500 hover:text-slate-300 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* 2. Guide visuel d'installation iOS Safari (2 étapes claires) */}
      {showIosGuide && (
        <div
          className="fixed left-4 right-4 z-[9999] sm:hidden animate-in slide-in-from-bottom duration-300"
          style={{ bottom: 'calc(5.5rem + env(safe-area-inset-bottom))' }}
        >
          <div className="bg-slate-900/95 backdrop-blur-md text-white rounded-3xl p-4 shadow-2xl border border-white/10 space-y-3 relative">
            <button
              type="button"
              onClick={dismissIosGuide}
              aria-label="Fermer"
              className="absolute top-3 right-3 w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
            >
              <X size={14} />
            </button>
            <div className="flex items-center gap-3 pr-7">
              <div className="w-10 h-10 rounded-2xl bg-blue-600/25 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
                <Smartphone size={20} />
              </div>
              <div>
                <h3 className="text-xs font-black tracking-tight">Installer Agence Pro sur iPhone</h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Profitez du mode plein écran et des raccourcis rapides :
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 flex items-center gap-2">
                <Share size={15} className="text-sky-400 shrink-0" />
                <span className="font-semibold text-slate-200 leading-tight">
                  1. Touchez <strong>Partager</strong> en bas
                </span>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-2.5 flex items-center gap-2">
                <PlusSquare size={15} className="text-emerald-400 shrink-0" />
                <span className="font-semibold text-slate-200 leading-tight">
                  2. <strong>Sur l’écran d’accueil</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Bouton discret permanent PC */}
      {deferredPrompt && !showPopUp && (
        <div className="fixed bottom-4 right-4 z-[9999] hidden sm:block">
          <button
            onClick={handleInstallClick}
            className="flex items-center gap-2 bg-slate-950 hover:bg-slate-900 text-white text-xs font-bold px-4 py-3 rounded-xl shadow-xl border border-slate-800 transition-all active:scale-95 cursor-pointer"
          >
            <Download size={14} className="text-indigo-400" />
            {t('pwa.title')}
          </button>
        </div>
      )}
    </>
  )
}
