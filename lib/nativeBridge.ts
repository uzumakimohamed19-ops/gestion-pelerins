'use client'

import { Capacitor } from '@capacitor/core'

interface AgenceProNativeBridge {
  setNavBarTheme?: (hexColor: string, useDarkIcons: boolean) => void
  setSecureScreen?: (enabled: boolean) => void
  openAppSettings?: () => void
  consumePendingShortcut?: () => string
}

declare global {
  interface Window {
    AgenceProNative?: AgenceProNativeBridge
    __apPendingShortcutRoute?: string | null
  }
}

function getBridge(): AgenceProNativeBridge | null {
  if (typeof window === 'undefined') return null
  return window.AgenceProNative ?? null
}

/**
 * Synchronise la couleur et le contraste des icônes de la barre de navigation
 * système tout en bas d'Android (clair/sombre).
 */
export function syncAndroidNavBarTheme(isDark: boolean): void {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return
  const bridge = getBridge()
  if (!bridge?.setNavBarTheme) return
  try {
    bridge.setNavBarTheme(isDark ? '#0E1014' : '#FFFFFF', !isDark)
  } catch {
    // ignore
  }
}

/**
 * Active/désactive FLAG_SECURE sur Android (masque l'aperçu multitâche et
 * protège les écrans financiers et passeports).
 */
export function setAndroidSecureScreen(enabled: boolean): void {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return
  const bridge = getBridge()
  if (!bridge?.setSecureScreen) return
  try {
    bridge.setSecureScreen(enabled)
  } catch {
    // ignore
  }
}

/**
 * Ouvre directement la page Réglages système de l'application (utile si une
 * permission caméra ou notifications a été refusée définitivement).
 */
export function openNativeAppSettings(): boolean {
  if (!Capacitor.isNativePlatform()) return false
  const bridge = getBridge()
  if (bridge?.openAppSettings) {
    try {
      bridge.openAppSettings()
      return true
    } catch {
      return false
    }
  }
  return false
}

/**
 * Consomme un éventuel raccourci d'icône (Android App Shortcut ou iOS Quick Action)
 * mis en attente lors du lancement à froid.
 */
export function consumePendingNativeShortcut(): string | null {
  if (typeof window === 'undefined') return null
  const fromWindow = window.__apPendingShortcutRoute
  if (fromWindow && fromWindow.startsWith('/')) {
    window.__apPendingShortcutRoute = null
    return fromWindow
  }
  const bridge = getBridge()
  if (bridge?.consumePendingShortcut) {
    try {
      const fromAndroid = bridge.consumePendingShortcut()
      if (fromAndroid && fromAndroid.startsWith('/')) return fromAndroid
    } catch {
      // ignore
    }
  }
  return null
}
