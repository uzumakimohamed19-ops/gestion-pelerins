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

function sanitizeCacheFileName(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || `document-${Date.now()}.bin`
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
 * Déclenche un téléchargement fichier navigateur classique (utilisé uniquement sur PC desktop
 * ou lorsqu'un utilisateur clique explicitement sur « Enregistrer sur l'appareil »).
 */
export function triggerBrowserFileSave(blob: Blob, fileName: string, mimeType?: string): void {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = mimeType || blob.type || 'application/octet-stream'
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
    }, 1500)
  } catch {
    saveAs(blob, safeName)
  }
}

/**
 * Partage un fichier (PDF, ZIP, image, Excel) en 1 clic vers WhatsApp / Fichiers / Mail
 * sur Android/iOS (Capacitor ou PWA mobile), avec repli automatique sur enregistrement in-app.
 */
export async function shareBlobNatively({
  blob,
  fileName,
  title,
  text,
  mimeType,
}: NativeShareBlobParams): Promise<NativeShareResult> {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = mimeType || blob.type || 'application/octet-stream'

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
      await saveBlobToDevice({ blob, fileName: safeName, mimeType: resolvedType })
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
  await saveBlobToDevice({ blob, fileName: safeName, mimeType: resolvedType })
  return 'downloaded'
}

/**
 * Enregistre le fichier (PDF, ZIP, XLSX, image) 100 % façon native :
 * - Android Capacitor : MediaStore.Downloads -> Téléchargements/AgencePro/ (zéro Chrome)
 * - iOS Capacitor : Documents/AgencePro/
 * - PWA mobile / standalone : stockage direct dans Mes téléchargements (IndexedDB) + pilule
 *   native « Ouvrir / Partager » SANS JAMAIS déclencher la barre/popup Chrome !
 * - PC Desktop (navigateur non-PWA) : téléchargement disque + historique in-app.
 */
export async function saveBlobToDevice({
  blob,
  fileName,
  mimeType,
  taskId,
  forceBrowserDownload = false,
}: {
  blob: Blob
  fileName: string
  mimeType?: string
  taskId?: string
  forceBrowserDownload?: boolean
}): Promise<{ savedPath?: string; nativeUri?: string; record?: DownloadedFileRecord }> {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = mimeType || blob.type || 'application/octet-stream'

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
      return {
        savedPath: record.displayPath,
        nativeUri: written.uri,
        record,
      }
    } catch {
      // Dernier repli si Documents indisponible
    }
  }

  // 2. Mode PWA / Mobile Web : ZERO action Chrome automatique !
  // On stocke dans IndexedDB + pilule native Agence Pro (Ouvrir dans la visionneuse / Partager).
  // Sur PC desktop classique (non-PWA), on déclenche aussi le téléchargement disque habituel.
  const shouldKeepInAppOnly = !forceBrowserDownload && (isStandalonePwa() || isMobileOrNativeDevice())

  if (!shouldKeepInAppOnly) {
    triggerBrowserFileSave(blob, safeName, resolvedType)
  }

  const record = await recordCompletedDownload({
    id: taskId,
    fileName: safeName,
    mimeType: resolvedType,
    blob,
    displayPath: shouldKeepInAppOnly
      ? 'Enregistré dans Mes téléchargements'
      : `Téléchargements/${safeName}`,
  })

  return {
    savedPath: record.displayPath,
    record,
  }
}

export interface OpenDownloadedResult {
  previewBlob?: Blob
  previewUrl?: string
  previewMime?: string
  openedExternally?: boolean
}

/**
 * Ouvre un fichier téléchargé directement depuis l'application :
 * - Android Capacitor : Intent.ACTION_VIEW natif (sans Chrome)
 * - iOS Capacitor : Aperçu rapide / Partage natif
 * - PWA / Web :
 *   - PDF & Image -> retourne `previewBlob` + `previewUrl` pour notre lecteur natif Canvas intégré !
 *   - Autres (Excel, ZIP) -> feuille de partage native mobile (ou export disque sur PC).
 */
export async function openDownloadedRecord(
  record: DownloadedFileRecord
): Promise<OpenDownloadedResult> {
  // 1. Android natif -> ouverture directe dans le lecteur natif
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && record.nativeUri) {
    const opened = openAndroidLocalFile(record.nativeUri, record.mimeType)
    if (opened) return { openedExternally: true }
  }

  const blob = await getDownloadedFileBlob(record.id, record.mimeType, record.fileName)

  // 2. iOS natif -> partage / Aperçu rapide natif
  if (Capacitor.isNativePlatform()) {
    if (blob) {
      await shareBlobNatively({
        blob,
        fileName: record.fileName,
        title: record.fileName,
        mimeType: record.mimeType,
      })
      return { openedExternally: true }
    }
    return { openedExternally: false }
  }

  // 3. PWA / Web
  if (!blob) return { openedExternally: false }
  const lowerName = (record.fileName || '').toLowerCase()
  const mime = (record.mimeType || blob.type || '').toLowerCase()
  const isPdf = mime.includes('pdf') || lowerName.endsWith('.pdf')
  const isImage = mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/.test(lowerName)

  if (isPdf || isImage) {
    const finalMime = isPdf ? 'application/pdf' : mime || 'image/png'
    const typedBlob = blob.type === finalMime ? blob : new Blob([blob], { type: finalMime })
    const objectUrl = URL.createObjectURL(typedBlob)
    return {
      previewBlob: typedBlob,
      previewUrl: objectUrl,
      previewMime: finalMime,
      openedExternally: false,
    }
  }

  // Pour Excel / ZIP en PWA mobile : proposer directement la feuille native Partager / Ouvrir dans Excel/Fichiers
  if (isStandalonePwa() || isMobileOrNativeDevice()) {
    const shared = await shareBlobNatively({
      blob,
      fileName: record.fileName,
      title: record.fileName,
      mimeType: record.mimeType,
    })
    if (shared !== 'cancelled') {
      return { openedExternally: true }
    }
    return { openedExternally: true }
  }

  triggerBrowserFileSave(blob, record.fileName, record.mimeType)
  return { openedExternally: true }
}

/**
 * Exporte explicitement un fichier déjà en cache vers le dossier Téléchargements du système
 * (uniquement quand l'utilisateur clique sur le bouton « Enregistrer sur l'appareil »).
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
