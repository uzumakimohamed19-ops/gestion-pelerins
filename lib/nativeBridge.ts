'use client'

import { Capacitor } from '@capacitor/core'

export interface NativeAppVersionInfo {
  versionName: string
  versionCode: number
}

export interface ApkDownloadProgressEvent {
  status: 'downloading' | 'installing' | 'needs_permission' | 'error'
  percent: number
  loadedBytes: number
  totalBytes: number
  message: string
}

interface AgenceProNativeBridge {
  setNavBarTheme?: (hexColor: string, useDarkIcons: boolean) => void
  setSecureScreen?: (enabled: boolean) => void
  openAppSettings?: () => void
  consumePendingShortcut?: () => string
  isFirebaseConfigured?: () => boolean
  getAppVersionInfo?: () => string
  downloadAndInstallApk?: (apkUrl: string) => void
  installCachedApk?: () => void
  saveFileToDownloads?: (base64Data: string, fileName: string, mimeType: string) => string
  openLocalFile?: (uriString: string, mimeType: string) => boolean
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

/**
 * Indique si Firebase (google-services.json) est configuré dans l'APK Android.
 * Retourne false par défaut si absent afin d'éviter un crash natif FirebaseApp.
 */
export function isNativeFirebasePushConfigured(): boolean {
  if (!Capacitor.isNativePlatform()) return false
  if (Capacitor.getPlatform() !== 'android') return true
  const bridge = getBridge()
  if (!bridge?.isFirebaseConfigured) return false
  try {
    return bridge.isFirebaseConfigured() === true
  } catch {
    return false
  }
}

/**
 * Retourne versionName / versionCode natifs installés sur Android.
 */
export function getNativeAppVersion(): NativeAppVersionInfo | null {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null
  const bridge = getBridge()
  if (!bridge?.getAppVersionInfo) return null
  try {
    const parsed = JSON.parse(bridge.getAppVersionInfo()) as Partial<NativeAppVersionInfo>
    if (typeof parsed.versionName === 'string' && typeof parsed.versionCode === 'number') {
      return { versionName: parsed.versionName, versionCode: parsed.versionCode }
    }
  } catch {
    // ignore
  }
  return null
}

/**
 * Télécharge l'APK directement dans l'application Android (avec progression temps réel)
 * puis déclenche l'installateur système natif.
 */
export function downloadAndInstallAndroidApk(apkUrl: string): boolean {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return false
  const bridge = getBridge()
  if (!bridge?.downloadAndInstallApk) return false
  try {
    bridge.downloadAndInstallApk(apkUrl)
    return true
  } catch {
    return false
  }
}

/**
 * Relance l'installation de l'APK déjà téléchargé en cache (après accord
 * de la permission Android « Sources inconnues »).
 */
export function installCachedAndroidApk(): boolean {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return false
  const bridge = getBridge()
  if (!bridge?.installCachedApk) return false
  try {
    bridge.installCachedApk()
    return true
  } catch {
    return false
  }
}

export interface NativeDownloadSaveResult {
  ok: boolean
  uri?: string
  displayPath?: string
  error?: string
}

/**
 * Enregistre un fichier (base64) directement dans Téléchargements/AgencePro
 * sur Android via MediaStore.Downloads (sans passer par Chrome).
 */
export function saveFileToAndroidDownloads(
  base64Data: string,
  fileName: string,
  mimeType: string
): NativeDownloadSaveResult | null {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return null
  const bridge = getBridge()
  if (!bridge?.saveFileToDownloads) return null
  try {
    const raw = bridge.saveFileToDownloads(base64Data, fileName, mimeType)
    return JSON.parse(raw) as NativeDownloadSaveResult
  } catch {
    return null
  }
}

/**
 * Ouvre directement un fichier enregistré sur Android dans son lecteur natif
 * (PDF, ZIP, Excel, image) sans ouvrir Chrome.
 */
export function openAndroidLocalFile(uriString: string, mimeType: string): boolean {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return false
  const bridge = getBridge()
  if (!bridge?.openLocalFile) return false
  try {
    return bridge.openLocalFile(uriString, mimeType) === true
  } catch {
    return false
  }
}
