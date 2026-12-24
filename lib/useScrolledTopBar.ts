'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Détecte de façon ultra-légère (rAF + hystérésis) si la page a scrollé au-delà de `threshold` px.
 * Utilisé pour activer l'effet d'en-tête translucide adaptatif + filet fin Retina.
 */
export function useScrolledTopBar(threshold = 10): boolean {
  const [scrolled, setScrolled] = useState(false)
  const scrolledRef = useRef(false)
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const check = () => {
      rafRef.current = null
      const y = window.scrollY || document.documentElement.scrollTop || 0
      const next = scrolledRef.current ? y > Math.max(2, threshold - 4) : y > threshold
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
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current)
    }
  }, [threshold])

  return scrolled
}
