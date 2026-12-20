'use client'

/**
 * Met à jour la pastille numérique sur l'icône de l'application sur l'écran d'accueil
 * (App Badging API supportée sur iOS 16.4+ PWA, Android Chrome PWA et desktop).
 */
export function updateAppIconBadge(count: number): void {
  if (typeof navigator === 'undefined') return
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>
    clearAppBadge?: () => Promise<void>
  }

  try {
    const safeCount = Math.max(0, Math.floor(Number(count) || 0))
    if (safeCount > 0 && typeof nav.setAppBadge === 'function') {
      void nav.setAppBadge(safeCount).catch(() => {})
    } else if (safeCount === 0 && typeof nav.clearAppBadge === 'function') {
      void nav.clearAppBadge().catch(() => {})
    }
  } catch {
    // Non supporté sur ce navigateur
  }
}
