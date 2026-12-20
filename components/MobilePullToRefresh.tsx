'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { hapticImpact, hapticSuccess } from '@/lib/nativeHaptics'

interface MobilePullToRefreshProps {
  onRefresh: () => Promise<void> | void
  label?: string
  disabled?: boolean
}

const THRESHOLD = 68
const MAX_PULL = 110

/**
 * Geste natif "Tirer vers le bas pour actualiser" (mobile uniquement).
 * N'interfère jamais avec le scroll normal ni avec les modales ouvertes.
 */
export default function MobilePullToRefresh({
  onRefresh,
  label = 'Actualisation...',
  disabled = false,
}: MobilePullToRefreshProps) {
  const [pullDistance, setPullDistance] = useState(0)
  const [refreshing, setRefreshing] = useState(false)

  const startYRef = useRef<number | null>(null)
  const startXRef = useRef<number | null>(null)
  const triggeredHapticRef = useRef(false)
  const refreshingRef = useRef(false)
  const pullDistanceRef = useRef(0)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    if (disabled || typeof window === 'undefined') return

    const isEligible = () => {
      if (window.innerWidth >= 1024) return false
      if (refreshingRef.current) return false
      if ((window.scrollY || document.documentElement.scrollTop || 0) > 2) return false
      return true
    }

    const handleTouchStart = (e: TouchEvent) => {
      if (!isEligible() || e.touches.length !== 1) {
        startYRef.current = null
        return
      }
      // Ne pas capturer si l'utilisateur démarre dans un conteneur interne déjà scrollé
      let node = e.target as HTMLElement | null
      while (node && node !== document.body) {
        if (node.scrollTop > 2) {
          startYRef.current = null
          return
        }
        node = node.parentElement
      }
      startYRef.current = e.touches[0].clientY
      startXRef.current = e.touches[0].clientX
      triggeredHapticRef.current = false
    }

    const handleTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || startXRef.current === null || e.touches.length !== 1) return
      if ((window.scrollY || document.documentElement.scrollTop || 0) > 2) {
        startYRef.current = null
        pullDistanceRef.current = 0
        setPullDistance(0)
        return
      }

      const dy = e.touches[0].clientY - startYRef.current
      const dx = Math.abs(e.touches[0].clientX - startXRef.current)

      // Ignorer si mouvement horizontal ou vers le haut
      if (dy <= 0 || dx > dy * 0.8) {
        if (pullDistanceRef.current !== 0) {
          pullDistanceRef.current = 0
          setPullDistance(0)
        }
        return
      }

      // Effet élastique naturel
      const eased = Math.min(MAX_PULL, Math.round(dy * 0.5))
      pullDistanceRef.current = eased
      setPullDistance(eased)

      if (eased >= THRESHOLD && !triggeredHapticRef.current) {
        triggeredHapticRef.current = true
        hapticImpact('light')
      }
    }

    const handleTouchEnd = async () => {
      if (startYRef.current === null) return
      startYRef.current = null
      startXRef.current = null

      const dist = pullDistanceRef.current
      if (dist >= THRESHOLD && !refreshingRef.current) {
        refreshingRef.current = true
        setRefreshing(true)
        pullDistanceRef.current = 56
        setPullDistance(56)
        try {
          await Promise.resolve(onRefreshRef.current())
          hapticSuccess()
        } catch {
          // silencieux
        } finally {
          setTimeout(() => {
            refreshingRef.current = false
            setRefreshing(false)
            pullDistanceRef.current = 0
            setPullDistance(0)
          }, 260)
        }
      } else {
        pullDistanceRef.current = 0
        setPullDistance(0)
      }
    }

    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchmove', handleTouchMove, { passive: true })
    window.addEventListener('touchend', handleTouchEnd, { passive: true })
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true })

    return () => {
      window.removeEventListener('touchstart', handleTouchStart)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('touchend', handleTouchEnd)
      window.removeEventListener('touchcancel', handleTouchEnd)
    }
  }, [disabled])

  if (pullDistance <= 6 && !refreshing) return null

  const progress = Math.min(1, pullDistance / THRESHOLD)
  const ready = pullDistance >= THRESHOLD

  return (
    <div
      className="lg:hidden fixed inset-x-0 z-[95] pointer-events-none flex justify-center px-4 transition-transform duration-150"
      style={{
        top: 'max(0.65rem, env(safe-area-inset-top))',
        transform: `translateY(${Math.max(0, pullDistance - 16)}px)`,
        opacity: Math.min(1, progress * 1.25),
      }}
    >
      <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/95 dark:bg-[#1C1C1E]/95 border border-slate-200 dark:border-slate-700 shadow-lg backdrop-blur-md text-xs font-extrabold text-slate-700 dark:text-slate-100">
        {refreshing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
            <span>{label}</span>
          </>
        ) : (
          <>
            <RefreshCw
              className={`w-4 h-4 transition-transform ${
                ready ? 'text-emerald-600' : 'text-slate-500'
              }`}
              style={{ transform: `rotate(${Math.round(progress * 180)}deg)` }}
            />
            <span>{ready ? 'Relâcher pour actualiser' : 'Tirer pour actualiser'}</span>
          </>
        )}
      </div>
    </div>
  )
}
