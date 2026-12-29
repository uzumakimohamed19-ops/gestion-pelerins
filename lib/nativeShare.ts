'use client'

import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { saveAs } from 'file-saver'
import { openAndroidLocalFile, saveFileToAndroidDownloads } from '@/lib/nativeBridge'
import {
  getDownloadedFileBlob,
  recordCompletedDownload,
  type DownloadedFileRecord,
} from '@/lib/nativeDownloads'

export interface NativeShareBlobParams {
  blob: Blob
  fileName: string
  title?: string
  text?: string
  mimeType?: string
}

export type NativeShareResult = 'shared' | 'downloaded' | 'cancelled'
export type NativeOpenExternalResult = 'opened' | 'cancelled' | 'needs_gesture' | 'unavailable'

function sanitizeCacheFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || `document-${Date.now()}.bin`
}

function resolveMimeType(fileName: string, mimeType?: string, blobType?: string): string {
  const candidate = mimeType || blobType
  if (candidate && candidate !== 'application/octet-stream') return candidate
  const lower = (fileName || '').toLowerCase()
  if (lower.endsWith('.pdf')) return 'application/pdf'
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  }
  if (lower.endsWith('.csv')) return 'text/csv;charset=utf-8'
  if (lower.endsWith('.zip')) return 'application/zip'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  if (lower.endsWith('.webp')) return 'image/webp'
  return candidate || 'application/octet-stream'
}

function isBrowserViewableFile(fileName: string, mimeType: string): boolean {
  const lower = (fileName || '').toLowerCase()
  const mime = (mimeType || '').toLowerCase()
  return (
    mime.includes('pdf') ||
    mime.startsWith('image/') ||
    lower.endsWith('.pdf') ||
    /\.(png|jpe?g|webp|gif)$/.test(lower)
  )
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Lecture du fichier impossible'))
    reader.onloadend = () => {
      const res = typeof reader.result === 'string' ? reader.result : ''
      const comma = res.indexOf(',')
      resolve(comma >= 0 ? res.slice(comma + 1) : res)
    }
    reader.readAsDataURL(blob)
  })
}

export function isMobileOrNativeDevice(): boolean {
  if (Capacitor.isNativePlatform()) return true
  if (typeof window === 'undefined') return false
  const ua = navigator.userAgent || ''
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || window.innerWidth < 1024
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    Boolean(nav.standalone) ||
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.matchMedia?.('(display-mode: fullscreen)').matches === true
  )
}

export function canShareFilesNatively(): boolean {
  if (Capacitor.isNativePlatform()) return true
  if (typeof navigator === 'undefined') return false
  return typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
}

/**
 * Déclenche un téléchargement fichier système standard (laisse l'OS ouvrir avec l'appli adaptée).
 */
export function triggerBrowserFileSave(blob: Blob, fileName: string, mimeType?: string): void {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = resolveMimeType(safeName, mimeType, blob.type)
  try {
    const typedBlob = blob.type === resolvedType ? blob : new Blob([blob], { type: resolvedType })
    const url = URL.createObjectURL(typedBlob)
    const link = document.createElement('a')
    link.href = url
    link.download = safeName
    link.rel = 'noopener'
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    window.setTimeout(() => {
      try {
        document.body.removeChild(link)
      } catch {}
      URL.revokeObjectURL(url)
    }, 2000)
  } catch {
    saveAs(blob, safeName)
  }
}

/**
 * Ouvre directement un Blob (PDF / Image) dans le lecteur natif du système/navigateur
 * SANS ouvrir la feuille de partage listant toutes les applis du téléphone.
 */
function openBlobDirectlyInViewer(blob: Blob, mimeType: string): boolean {
  try {
    const typedBlob = blob.type === mimeType ? blob : new Blob([blob], { type: mimeType })
    const url = URL.createObjectURL(typedBlob)
    const openedWin = window.open(url, '_blank', 'noopener')
    if (openedWin) {
      window.setTimeout(() => URL.revokeObjectURL(url), 120000)
      return true
    }
    URL.revokeObjectURL(url)
    return false
  } catch {
    return false
  }
}

/**
 * Ouvre directement le fichier avec l'application par défaut du téléphone (comme WhatsApp),
 * SANS afficher la feuille de partage contenant toutes les applis :
 * - Android Capacitor : `Intent.ACTION_VIEW` direct sur l'appli PDF/Excel/Image par défaut du téléphone.
 * - iOS Capacitor : ouverture directe dans le lecteur natif iOS (Quick Look / PDF viewer).
 * - PWA (iOS & Android) :
 *   - PDF / Image -> ouverture directe dans le lecteur natif PDF/Image du système (`window.open(blobUrl)`).
 *   - Excel / ZIP / CSV -> enregistrement/ouverture système directe (laisse l'OS ouvrir avec Excel/Fichiers).
 * - PC Desktop : ouverture directe dans le lecteur PDF/Image du navigateur ou téléchargement système.
 */
export async function openWithExternalApp({
  blob,
  fileName,
  mimeType,
  nativeUri,
  fromUserGesture = false,
}: {
  blob?: Blob | null
  fileName: string
  mimeType?: string
  nativeUri?: string
  fromUserGesture?: boolean
}): Promise<NativeOpenExternalResult> {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = resolveMimeType(safeName, mimeType, blob?.type)

  // 1. Android Capacitor -> Intent.ACTION_VIEW direct (appli par défaut du téléphone)
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    if (nativeUri) {
      const opened = openAndroidLocalFile(nativeUri, resolvedType)
      if (opened) return 'opened'
    }
    if (blob) {
      const base64Data = await blobToBase64(blob)
      const saved = saveFileToAndroidDownloads(base64Data, safeName, resolvedType)
      if (saved?.ok && saved.uri) {
        const opened = openAndroidLocalFile(saved.uri, resolvedType)
        if (opened) return 'opened'
      }
    }
    return 'unavailable'
  }

  // 2. iOS Capacitor -> ouverture directe dans le lecteur natif (PDF/Image) ou feuille système pour ZIP/XLSX
  if (Capacitor.isNativePlatform()) {
    if (blob && isBrowserViewableFile(safeName, resolvedType)) {
      if (openBlobDirectlyInViewer(blob, resolvedType)) return 'opened'
    }
    try {
      let targetUri = nativeUri
      if (!targetUri && blob) {
        const base64Data = await blobToBase64(blob)
        const written = await Filesystem.writeFile({
          path: `open_${Date.now()}_${safeName}`,
          data: base64Data,
          directory: Directory.Cache,
        })
        targetUri = written.uri
      }
      if (targetUri) {
        await Share.share({
          title: safeName,
          url: targetUri,
          files: [targetUri],
          dialogTitle: 'Ouvrir le fichier',
        })
        return 'opened'
      }
    } catch (err) {
      const msg = String(err || '').toLowerCase()
      if (msg.includes('cancel') || msg.includes('abort')) return 'cancelled'
    }
    return 'unavailable'
  }

  // 3. PWA & Web (iOS Safari, Android Chrome, Desktop) -> JAMAIS la feuille Partager avec toutes les applis !
  if (!blob) return 'unavailable'
  const typedBlob = blob.type === resolvedType ? blob : new Blob([blob], { type: resolvedType })

  // PDF & Images -> ouverture directe dans le lecteur natif du téléphone / navigateur
  if (isBrowserViewableFile(safeName, resolvedType)) {
    if (openBlobDirectlyInViewer(typedBlob, resolvedType)) {
      return 'opened'
    }
    // Si le navigateur a bloqué l'ouverture auto après une génération longue,
    // on déclenche le téléchargement système uniquement sur clic explicite (sinon la pilule « Ouvrir » reste prête).
    if (fromUserGesture) {
      triggerBrowserFileSave(typedBlob, safeName, resolvedType)
      return 'opened'
    }
    return 'needs_gesture'
  }

  // Excel, ZIP, CSV -> enregistrement système direct (le téléphone ouvre avec Excel / Fichiers)
  if (fromUserGesture || !isMobileOrNativeDevice()) {
    triggerBrowserFileSave(typedBlob, safeName, resolvedType)
    return 'opened'
  }

  triggerBrowserFileSave(typedBlob, safeName, resolvedType)
  return 'opened'
}

/**
 * Partage un fichier (PDF, ZIP, image, Excel) vers WhatsApp / Mail / Fichiers
 * (uniquement quand l'utilisateur clique explicitement sur « Partager »).
 */
export async function shareBlobNatively({
  blob,
  fileName,
  title,
  text,
  mimeType,
}: NativeShareBlobParams): Promise<NativeShareResult> {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = resolveMimeType(safeName, mimeType, blob.type)

  // 1. Mode App Native (Android APK / iOS via Capacitor)
  if (Capacitor.isNativePlatform()) {
    try {
      const base64Data = await blobToBase64(blob)
      const cachePath = `share_${Date.now()}_${safeName}`
      const written = await Filesystem.writeFile({
        path: cachePath,
        data: base64Data,
        directory: Directory.Cache,
      })

      await Share.share({
        title: title || safeName,
        text: text || title || safeName,
        url: written.uri,
        files: [written.uri],
        dialogTitle: title || 'Partager le document',
      })
      return 'shared'
    } catch (err) {
      const msg = String(err || '').toLowerCase()
      if (msg.includes('cancel') || msg.includes('abort')) {
        return 'cancelled'
      }
      await saveBlobToDevice({ blob, fileName: safeName, mimeType: resolvedType, autoOpen: false })
      return 'downloaded'
    }
  }

  // 2. Mode Web / PWA mobile (Web Share API Level 2 avec fichiers)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], safeName, { type: resolvedType })
      const canShare =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false

      if (canShare) {
        await navigator.share({
          title: title || safeName,
          text: text || title,
          files: [file],
        })
        return 'shared'
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return 'cancelled'
      }
    }
  }

  // 3. Repli -> enregistrement suivi dans le centre de téléchargement
  await saveBlobToDevice({ blob, fileName: safeName, mimeType: resolvedType, autoOpen: false })
  return 'downloaded'
}

/**
 * Enregistre le fichier puis l'ouvre directement avec l'application par défaut du téléphone
 * (comme WhatsApp — sans afficher la feuille de partage de toutes les applis).
 */
export async function saveBlobToDevice({
  blob,
  fileName,
  mimeType,
  taskId,
  forceBrowserDownload = false,
  autoOpen = true,
}: {
  blob: Blob
  fileName: string
  mimeType?: string
  taskId?: string
  forceBrowserDownload?: boolean
  autoOpen?: boolean
}): Promise<{ savedPath?: string; nativeUri?: string; record?: DownloadedFileRecord }> {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = resolveMimeType(safeName, mimeType, blob.type)

  // 1. Mode App Native (Android APK / iOS via Capacitor)
  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64(blob)

    if (Capacitor.getPlatform() === 'android') {
      const nativeRes = saveFileToAndroidDownloads(base64Data, safeName, resolvedType)
      if (nativeRes?.ok && nativeRes.uri) {
        const record = await recordCompletedDownload({
          id: taskId,
          fileName: safeName,
          mimeType: resolvedType,
          blob,
          displayPath: nativeRes.displayPath || `Téléchargements/AgencePro/${safeName}`,
          nativeUri: nativeRes.uri,
        })
        if (autoOpen) {
          void openWithExternalApp({
            blob,
            fileName: safeName,
            mimeType: resolvedType,
            nativeUri: nativeRes.uri,
          })
        }
        return {
          savedPath: record.displayPath,
          nativeUri: nativeRes.uri,
          record,
        }
      }
    }

    try {
      const relativePath = `AgencePro/${safeName}`
      const written = await Filesystem.writeFile({
        path: relativePath,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      })
      const record = await recordCompletedDownload({
        id: taskId,
        fileName: safeName,
        mimeType: resolvedType,
        blob,
        displayPath: `Documents/AgencePro/${safeName}`,
        nativeUri: written.uri,
      })
      if (autoOpen) {
        void openWithExternalApp({
          blob,
          fileName: safeName,
          mimeType: resolvedType,
          nativeUri: written.uri,
        })
      }
      return {
        savedPath: record.displayPath,
        nativeUri: written.uri,
        record,
      }
    } catch {
      // Dernier repli si Documents indisponible
    }
  }

  // 2. Mode PWA / Mobile Web & PC Desktop
  const isMobilePwa = !forceBrowserDownload && (isStandalonePwa() || isMobileOrNativeDevice())

  const record = await recordCompletedDownload({
    id: taskId,
    fileName: safeName,
    mimeType: resolvedType,
    blob,
    displayPath: isMobilePwa
      ? 'Enregistré dans Mes téléchargements'
      : `Téléchargements/${safeName}`,
  })

  if (autoOpen) {
    if (isMobilePwa) {
      void openWithExternalApp({
        blob,
        fileName: safeName,
        mimeType: resolvedType,
        fromUserGesture: false,
      })
    } else {
      triggerBrowserFileSave(blob, safeName, resolvedType)
    }
  } else if (!isMobilePwa) {
    triggerBrowserFileSave(blob, safeName, resolvedType)
  }

  return {
    savedPath: record.displayPath,
    record,
  }
}

export interface OpenDownloadedResult {
  openedExternally?: boolean
  cancelled?: boolean
}

/**
 * Ouvre directement un fichier téléchargé avec l'application par défaut du téléphone.
 */
export async function openDownloadedRecord(
  record: DownloadedFileRecord
): Promise<OpenDownloadedResult> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && record.nativeUri) {
    const opened = openAndroidLocalFile(record.nativeUri, record.mimeType)
    if (opened) return { openedExternally: true }
  }

  const blob = await getDownloadedFileBlob(record.id, record.mimeType, record.fileName)
  const result = await openWithExternalApp({
    blob,
    fileName: record.fileName,
    mimeType: record.mimeType,
    nativeUri: record.nativeUri,
    fromUserGesture: true,
  })

  if (result === 'cancelled') {
    return { openedExternally: true, cancelled: true }
  }
  return { openedExternally: result === 'opened' }
}

/**
 * Exporte explicitement un fichier déjà en cache vers le dossier Téléchargements du système.
 */
export async function exportDownloadedRecordToDevice(
  record: DownloadedFileRecord
): Promise<boolean> {
  const blob = await getDownloadedFileBlob(record.id, record.mimeType, record.fileName)
  if (!blob) return false
  triggerBrowserFileSave(blob, record.fileName, record.mimeType)
  return true
}

export async function shareDownloadedRecord(record: DownloadedFileRecord): Promise<boolean> {
  const blob = await getDownloadedFileBlob(record.id, record.mimeType, record.fileName)
  if (!blob) {
    if (Capacitor.isNativePlatform() && record.nativeUri) {
      try {
        await Share.share({
          title: record.fileName,
          url: record.nativeUri,
          files: [record.nativeUri],
          dialogTitle: 'Partager le document',
        })
        return true
      } catch {
        return false
      }
    }
    return false
  }
  const res = await shareBlobNatively({
    blob,
    fileName: record.fileName,
    title: record.fileName,
    mimeType: record.mimeType,
  })
  return res !== 'cancelled'
}
