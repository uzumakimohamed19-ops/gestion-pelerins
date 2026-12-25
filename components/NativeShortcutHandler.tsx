'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useWorkProfile } from '@/lib/ProfileContext'
import { consumePendingNativeShortcut } from '@/lib/nativeBridge'

const ALLOWED_SHORTCUT_ROUTES = new Set([
  '/hajj/ajouter-pelerin',
  '/hajj/liste-pelerins',
  '/hajj/comptabilite',
  '/hajj/dashboard',
])

/**
 * Relaye les raccourcis natifs d'icône (Android App Shortcuts & iOS Quick Actions)
 * vers la route cible dès que le profil utilisateur est déverrouillé.
 */
export default function NativeShortcutHandler() {
  const router = useRouter()
  const pathname = usePathname()
  const { profile, loading } = useWorkProfile()
  const queuedRouteRef = useRef<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const captureRoute = (raw?: string | null) => {
      if (!raw || !ALLOWED_SHORTCUT_ROUTES.has(raw)) return
      queuedRouteRef.current = raw
      if (profile && !loading && pathname !== raw) {
        queuedRouteRef.current = null
        router.push(raw)
      }
    }

    const initial = consumePendingNativeShortcut()
    if (initial) captureRoute(initial)

    const onShortcut = (e: Event) => {
      const detail = (e as CustomEvent<{ route?: string }>).detail
      captureRoute(detail?.route || consumePendingNativeShortcut())
    }

    window.addEventListener('agencepro:native-shortcut', onShortcut)
    return () => window.removeEventListener('agencepro:native-shortcut', onShortcut)
  }, [loading, pathname, profile, router])

  // Si un raccourci est arrivé avant le déverrouillage biométrique/PIN, l'exécuter dès l'ouverture
  useEffect(() => {
    if (loading || !profile) return
    const pending = queuedRouteRef.current || consumePendingNativeShortcut()
    if (pending && ALLOWED_SHORTCUT_ROUTES.has(pending)) {
      queuedRouteRef.current = null
      if (pathname !== pending) {
        router.push(pending)
      }
    }
  }, [loading, pathname, profile, router])

  return null
}
