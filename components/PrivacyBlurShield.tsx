'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Capacitor } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'
import { Lock } from 'lucide-react'
import { setAndroidSecureScreen } from '@/lib/nativeBridge'
import { useHajjPreferences } from '@/lib/hajjPreferences'

/**
 * Mode Confidentialité Bancaire + Protection Native Android FLAG_SECURE :
 * - Sur Android Capacitor : active FLAG_SECURE sur les routes sensibles (/hajj, /agence)
 *   pour masquer automatiquement l'aperçu dans le sélecteur multitâche et protéger
 *   les données financières & passeports.
 * - Sur iOS Capacitor & PWA : masque instantanément l'écran dès le passage en arrière-plan
 *   (appStateChange + visibilitychange).
 */
export default function PrivacyBlurShield() {
  const pathname = usePathname()
  const { prefs } = useHajjPreferences()
  const [hidden, setHidden] = useState(false)

  const isSensitiveRoute = Boolean(
    prefs.privacyBlurEnabled &&
      pathname &&
      (pathname.startsWith('/hajj') || pathname.startsWith('/agence'))
  )

  // Synchronisation FLAG_SECURE natif Android selon la sensibilité de la route
  useEffect(() => {
    setAndroidSecureScreen(isSensitiveRoute)
    return () => {
      setAndroidSecureScreen(false)
    }
  }, [isSensitiveRoute])

  useEffect(() => {
    if (!isSensitiveRoute || typeof document === 'undefined') {
      setHidden(false)
      return
    }

    const onVisibility = () => {
      setHidden(document.visibilityState === 'hidden')
    }

    document.addEventListener('visibilitychange', onVisibility)

    let removeCapListener: (() => void) | null = null
    if (Capacitor.isNativePlatform()) {
      const subPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        setHidden(!isActive)
      })
      removeCapListener = () => {
        void subPromise.then((sub) => sub.remove())
      }
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      removeCapListener?.()
      setHidden(false)
    }
  }, [isSensitiveRoute])

  if (!hidden) return null

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[999998] bg-white/95 dark:bg-[#0E1014]/98 backdrop-blur-2xl flex flex-col items-center justify-center gap-3 select-none"
    >
      <div className="w-14 h-14 rounded-2xl bg-slate-900 dark:bg-[#1E222B] text-white flex items-center justify-center shadow-lg">
        <Lock size={24} />
      </div>
      <div className="text-center">
        <p className="text-sm font-black text-slate-900 dark:text-[#F1F5F9] tracking-tight uppercase">
          Agence Pro
        </p>
        <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
          Session protégée
        </p>
      </div>
    </div>
  )
}
