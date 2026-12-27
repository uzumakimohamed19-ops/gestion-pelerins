'use client'

import { Capacitor } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { getHajjPreferences } from '@/lib/hajjPreferences'

let lastNavHapticAt = 0
let lastTapHapticAt = 0

function isHapticsActive(): boolean {
  return getHajjPreferences().hapticsEnabled !== false
}

function canUseWebVibrate(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function'
  )
}

function vibrateWeb(pattern: number | number[]) {
  if (!canUseWebVibrate()) return
  try {
    navigator.vibrate(pattern)
  } catch {
    // Certains navigateurs ignorent vibrate sans geste utilisateur actif
  }
}

/**
 * Retour haptique dédié aux boutons de la barre de navigation (mobile Android & iOS).
 * Léger, net et instantané sans être fatigant.
 */
export function hapticNav(): void {
  if (!isHapticsActive()) return
  const now = Date.now()
  if (now - lastNavHapticAt < 35) return
  lastNavHapticAt = now

  if (Capacitor.isNativePlatform()) {
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    return
  }
  vibrateWeb(10)
}

/**
 * Micro-vibration de sélection (filtres, onglets, cases à cocher, pilules).
 */
export function hapticTap(): void {
  if (!isHapticsActive()) return
  const now = Date.now()
  if (now - lastTapHapticAt < 30) return
  lastTapHapticAt = now

  if (Capacitor.isNativePlatform()) {
    void Haptics.selectionChanged().catch(() => {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
    })
    return
  }
  vibrateWeb(7)
}

/**
 * Impact tactile (ouverture de tiroir, seuil pull-to-refresh, bouton principal).
 */
export function hapticImpact(style: 'light' | 'medium' | 'heavy' = 'medium'): void {
  if (!isHapticsActive()) return
  if (Capacitor.isNativePlatform()) {
    const capStyle =
      style === 'light'
        ? ImpactStyle.Light
        : style === 'heavy'
          ? ImpactStyle.Heavy
          : ImpactStyle.Medium
    void Haptics.impact({ style: capStyle }).catch(() => {})
    return
  }
  vibrateWeb(style === 'light' ? 9 : style === 'heavy' ? 22 : 14)
}

/**
 * Confirmation positive intelligente (scan passeport réussi, pèlerin enregistré, paiement validé, export/partage terminé).
 */
export function hapticSuccess(): void {
  if (!isHapticsActive()) return
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => {})
    return
  }
  vibrateWeb([12, 38, 22])
}

/**
 * Vibration d'avertissement (confirmation de suppression, double-retour pour quitter).
 */
export function hapticWarning(): void {
  if (!isHapticsActive()) return
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Warning }).catch(() => {})
    return
  }
  vibrateWeb([18, 42, 18])
}

/**
 * Vibration d'erreur (champ invalide, échec réseau ou action refusée).
 */
export function hapticError(): void {
  if (!isHapticsActive()) return
  if (Capacitor.isNativePlatform()) {
    void Haptics.notification({ type: NotificationType.Error }).catch(() => {})
    return
  }
  vibrateWeb([26, 36, 26, 36, 36])
}
