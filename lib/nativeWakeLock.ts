'use client'

import { useEffect } from 'react'

type WakeLockSentinelLike = {
  released?: boolean
  release: () => Promise<void>
}

let activeLocks = 0
let sentinel: WakeLockSentinelLike | null = null

async function requestSentinel(): Promise<void> {
  if (typeof navigator === 'undefined') return
  const wl = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock
  if (!wl || typeof wl.request !== 'function') return
  if (sentinel && !sentinel.released) return
  try {
    sentinel = await wl.request('screen')
  } catch {
    sentinel = null
  }
}

async function releaseSentinel(): Promise<void> {
  if (!sentinel) return
  try {
    await sentinel.release()
  } catch {}
  sentinel = null
}

/**
 * Empêche la mise en veille de l'écran pendant les tâches critiques terrain
 * (scan de passeports en série, export ZIP, répartition hôtelière).
 */
export function acquireScreenWakeLock(): () => void {
  activeLocks++
  if (activeLocks === 1) {
    void requestSentinel()
  }

  const onVisibility = () => {
    if (document.visibilityState === 'visible' && activeLocks > 0) {
      void requestSentinel()
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility)
  }

  let released = false
  return () => {
    if (released) return
    released = true
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility)
    }
    activeLocks = Math.max(0, activeLocks - 1)
    if (activeLocks === 0) {
      void releaseSentinel()
    }
  }
}

/**
 * Hook léger pour maintenir l'écran allumé tant que `active === true`.
 */
export function useScreenWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return
    return acquireScreenWakeLock()
  }, [active])
}
