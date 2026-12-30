'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Détecte de façon ultra-légère (rAF + hystérésis large anti-oscillation)
 * si la page a scrollé au-delà de `threshold` px.
 * Utilisé pour activer l'en-tête flottant minimaliste (icônes aux coins).
 */
export function useScrolledTopBar(threshold = 24): boolean {
  const [scrolled, setScrolled] = useState(false)
  const scrolledRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const enterAt = Math.max(12, threshold)
    const exitAt = Math.max(4, Math.floor(enterAt * 0.35))

    const readScrollY = () =>
      Math.max(
        window.scrollY || 0,
        document.documentElement?.scrollTop || 0,
        document.body?.scrollTop || 0
      )

    const check = () => {
      rafRef.current = null
      const y = readScrollY()
      const next = scrolledRef.current ? y > exitAt : y > enterAt
      if (next !== scrolledRef.current) {
        scrolledRef.current = next
        setScrolled(next)
      }
    }

    const onScroll = () => {
      if (rafRef.current !== null) return
      rafRef.current = window.requestAnimationFrame(check)
    }

    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    window.addEventListener('orientationchange', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('orientationchange', onScroll)
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    }
  }, [threshold])

  return scrolled
}
