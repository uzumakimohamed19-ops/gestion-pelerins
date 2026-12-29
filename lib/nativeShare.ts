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
 * Déclenche un téléchargement fichier navigateur classique.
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
 * Ouvre le fichier avec l'application compatible de l'appareil (« Ouvrir avec… ») :
 * - Android Capacitor : sélecteur natif `Intent.ACTION_VIEW` (« Ouvrir avec » : Drive PDF, Acrobat, Excel, etc.)
 * - iOS Capacitor : feuille native iOS (« Ouvrir dans… », Fichiers, Aperçu, Livres, WhatsApp…)
 * - PWA mobile (iOS & Android) : feuille système « Ouvrir avec / Partager » (`navigator.share` avec fichier),
 *   avec repli sur ouverture directe système si l'action est déclenchée manuellement.
 * - PC Desktop : ouverture dans le lecteur natif du navigateur (PDF/Image) ou téléchargement système (Excel/ZIP).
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

  // 1. Android Capacitor -> Intent.ACTION_VIEW natif (« Ouvrir avec »)
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    if (nativeUri) {
      const opened = openAndroidLocalFile(nativeUri, resolvedType)
      if (opened) return 'opened'
    }
    if (blob) {
      try {
        const base64Data = await blobToBase64(blob)
        const written = await Filesystem.writeFile({
          path: `open_${Date.now()}_${safeName}`,
          data: base64Data,
          directory: Directory.Cache,
        })
        await Share.share({
          title: safeName,
          url: written.uri,
          files: [written.uri],
          dialogTitle: 'Ouvrir avec',
        })
        return 'opened'
      } catch (err) {
        const msg = String(err || '').toLowerCase()
        if (msg.includes('cancel') || msg.includes('abort')) return 'cancelled'
      }
    }
    return 'unavailable'
  }

  // 2. iOS Capacitor -> feuille native iOS (« Ouvrir dans… », Fichiers, Livres, Acrobat, Excel…)
  if (Capacitor.isNativePlatform()) {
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
          dialogTitle: 'Ouvrir avec',
        })
        return 'opened'
      }
    } catch (err) {
      const msg = String(err || '').toLowerCase()
      if (msg.includes('cancel') || msg.includes('abort')) return 'cancelled'
    }
    return 'unavailable'
  }

  // 3. PWA & Web
  if (!blob) return 'unavailable'
  const typedBlob = blob.type === resolvedType ? blob : new Blob([blob], { type: resolvedType })

  // 3a. Mobile / PWA -> feuille native système « Ouvrir avec / Partager » (avec le vrai fichier)
  if (isMobileOrNativeDevice() || isStandalonePwa()) {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([typedBlob], safeName, { type: resolvedType })
        const canShare =
          typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false

        if (canShare) {
          await navigator.share({
            title: safeName,
            files: [file],
          })
          return 'opened'
        }
      } catch (err) {
        const errName = (err as { name?: string })?.name || ''
        if (errName === 'AbortError') return 'cancelled'
        // Si la génération du PDF a pris quelques secondes, le navigateur demande un clic frais
        // pour afficher la feuille système : on laisse la pilule « Ouvrir avec… » en haut.
        if (errName === 'NotAllowedError' && !fromUserGesture) {
          return 'needs_gesture'
        }
      }
    }

    // Repli sur clic explicite (ou si le type de fichier n'est pas accepté par navigator.canShare)
    if (fromUserGesture) {
      const lower = safeName.toLowerCase()
      const isViewable =
        resolvedType.includes('pdf') ||
        resolvedType.startsWith('image/') ||
        lower.endsWith('.pdf') ||
        /\.(png|jpe?g|webp|gif)$/.test(lower)

      if (isViewable) {
        const url = URL.createObjectURL(typedBlob)
        const openedWin = window.open(url, '_blank', 'noopener')
        if (openedWin) {
          window.setTimeout(() => URL.revokeObjectURL(url), 60000)
          return 'opened'
        }
        URL.revokeObjectURL(url)
      }

      triggerBrowserFileSave(typedBlob, safeName, resolvedType)
      return 'opened'
    }

    return 'needs_gesture'
  }

  // 3b. PC Desktop -> ouverture directe dans le lecteur système/navigateur pour PDF/Images, sinon téléchargement
  const lower = safeName.toLowerCase()
  const isViewableDesktop =
    resolvedType.includes('pdf') ||
    resolvedType.startsWith('image/') ||
    lower.endsWith('.pdf') ||
    /\.(png|jpe?g|webp|gif)$/.test(lower)

  if (fromUserGesture && isViewableDesktop) {
    const url = URL.createObjectURL(typedBlob)
    const openedWin = window.open(url, '_blank', 'noopener')
    if (openedWin) {
      window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      return 'opened'
    }
    URL.revokeObjectURL(url)
  }

  triggerBrowserFileSave(typedBlob, safeName, resolvedType)
  return 'opened'
}

/**
 * Partage un fichier (PDF, ZIP, image, Excel) en 1 clic vers WhatsApp / Fichiers / Mail
 * sur Android/iOS (Capacitor ou PWA mobile), avec repli automatique sur enregistrement.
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
 * Enregistre le fichier (PDF, ZIP, XLSX, image) puis propose immédiatement de l'ouvrir
 * avec une application compatible (« Ouvrir avec… ») sur Capacitor ET sur PWA :
 * - Android Capacitor : enregistre dans Téléchargements/AgencePro/ puis lance `Intent.ACTION_VIEW` (« Ouvrir avec »)
 * - iOS Capacitor : enregistre dans Documents/AgencePro/ puis ouvre la feuille native iOS
 * - PWA mobile : enregistre dans Mes téléchargements puis lance la feuille native « Ouvrir avec »
 *   (et garde la pilule « Ouvrir avec… » en haut si le navigateur demande un clic frais)
 * - PC Desktop : téléchargement système + historique in-app.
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

  if (!isMobilePwa) {
    triggerBrowserFileSave(blob, safeName, resolvedType)
  }

  const record = await recordCompletedDownload({
    id: taskId,
    fileName: safeName,
    mimeType: resolvedType,
    blob,
    displayPath: isMobilePwa
      ? 'Prêt à ouvrir avec une application'
      : `Téléchargements/${safeName}`,
  })

  if (autoOpen && isMobilePwa) {
    void openWithExternalApp({
      blob,
      fileName: safeName,
      mimeType: resolvedType,
      fromUserGesture: false,
    })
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
 * Ouvre directement un fichier téléchargé avec les applications compatibles de l'appareil
 * (« Ouvrir avec… ») — Capacitor Android/iOS, PWA mobile et PC.
 */
export async function openDownloadedRecord(
  record: DownloadedFileRecord
): Promise<OpenDownloadedResult> {
  // 1. Android natif -> Intent.ACTION_VIEW (« Ouvrir avec »)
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
