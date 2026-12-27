'use client'

import { useEffect, useState } from 'react'
import AppSplashScreen from '@/components/AppSplashScreen'
import { getHajjPreferences } from '@/lib/hajjPreferences'

const SPLASH_SESSION_KEY = 'agencepro_launch_splash_done'

/**
 * Séquence d'ouverture cinématographique avec écriture progressive (~2,0 s) :
 * - Rendue dès le tout premier frame (SSR) pour éliminer tout flash intermédiaire.
 * - Masquée instantanément en CSS (<head>) si la session a déjà joué l'intro.
 * - Zoom avant fluide 60 FPS GPU vers l'application une fois l'écriture achevée.
 */
export default function AppLaunchSplash() {
  const [visible, setVisible] = useState(true)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    try {
      if (
        !getHajjPreferences().splashAnimationEnabled ||
        sessionStorage.getItem(SPLASH_SESSION_KEY) === '1'
      ) {
        document.documentElement.setAttribute('data-ap-splash-done', '1')
        setVisible(false)
        return
      }
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1')
    } catch {}

    const startExitTimer = window.setTimeout(() => {
      setExiting(true)
    }, 1560)

    const unmountTimer = window.setTimeout(() => {
      try {
        document.documentElement.setAttribute('data-ap-splash-done', '1')
      } catch {}
      setVisible(false)
    }, 2040)

    return () => {
      window.clearTimeout(startExitTimer)
      window.clearTimeout(unmountTimer)
    }
  }, [])

  if (!visible) return null

  return <AppSplashScreen id="ap-launch-splash" exiting={exiting} />
}
