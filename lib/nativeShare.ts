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

export function canShareFilesNatively(): boolean {
  if (Capacitor.isNativePlatform()) return true
  if (typeof navigator === 'undefined') return false
  return typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
}

/**
 * Partage un fichier (PDF, ZIP, image, Excel) en 1 clic vers WhatsApp / Fichiers / Mail
 * sur Android/iOS (Capacitor ou PWA mobile), avec repli automatique sur enregistrement natif.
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
      // Repli vers enregistrement natif MediaStore (jamais Chrome)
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

  // 3. Repli PC / navigateur sans Web Share fichiers -> enregistrement suivi dans le centre de téléchargement
  await saveBlobToDevice({ blob, fileName: safeName, mimeType: resolvedType })
  return 'downloaded'
}

/**
 * Enregistre directement le fichier (PDF, ZIP, XLSX, image) sur le téléphone ou l'ordinateur
 * AVEC suivi intégré dans l'application (Capacitor Android/iOS + PWA) :
 * - Android Capacitor : MediaStore.Downloads -> Téléchargements/AgencePro/ (zéro passage par Chrome)
 * - iOS Capacitor : Documents/AgencePro/
 * - PWA / Web : Téléchargement + mise en cache IndexedDB pour réouverture / partage depuis l'appli.
 */
export async function saveBlobToDevice({
  blob,
  fileName,
  mimeType,
  taskId,
}: {
  blob: Blob
  fileName: string
  mimeType?: string
  taskId?: string
}): Promise<{ savedPath?: string; nativeUri?: string; record?: DownloadedFileRecord }> {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = mimeType || blob.type || 'application/octet-stream'

  // 1. Mode App Native (Android APK / iOS via Capacitor)
  if (Capacitor.isNativePlatform()) {
    const base64Data = await blobToBase64(blob)

    // 1a. Android -> MediaStore.Downloads (vrai dossier Téléchargements/AgencePro, zéro Chrome)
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

    // 1b. iOS ou repli Capacitor Filesystem -> Documents/AgencePro/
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

  // 2. Mode Web / PWA (Mobile & Desktop) : téléchargement direct + enregistrement dans le centre in-app
  try {
    const typedBlob = blob.type ? blob : new Blob([blob], { type: resolvedType })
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

  const record = await recordCompletedDownload({
    id: taskId,
    fileName: safeName,
    mimeType: resolvedType,
    blob,
    displayPath: `Téléchargements/${safeName}`,
  })

  return {
    savedPath: record.displayPath,
    record,
  }
}

/**
 * Ouvre un fichier téléchargé directement depuis l'application :
 * - Android Capacitor : ouvre l'URI natif via Intent.ACTION_VIEW (lecteur PDF/ZIP/Excel du téléphone, sans Chrome)
 * - iOS Capacitor : ouvre la feuille native (Aperçu rapide / Fichiers)
 * - PWA : retourne une URL d'aperçu interne (PDF/image) ou relance le téléchargement/partage.
 */
export async function openDownloadedRecord(
  record: DownloadedFileRecord
): Promise<{ previewUrl?: string; previewMime?: string; openedExternally?: boolean }> {
  // 1. Android natif -> ouverture directe dans le lecteur natif
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' && record.nativeUri) {
    const opened = openAndroidLocalFile(record.nativeUri, record.mimeType)
    if (opened) return { openedExternally: true }
  }

  const blob = await getDownloadedFileBlob(record.id)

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

  // 3. PWA / Web : aperçu intégré pour PDF et images, téléchargement direct sinon
  if (!blob) return { openedExternally: false }
  const mime = (record.mimeType || blob.type || '').toLowerCase()
  const isPreviewable = mime.includes('pdf') || mime.startsWith('image/')
  const objectUrl = URL.createObjectURL(blob)

  if (isPreviewable) {
    return { previewUrl: objectUrl, previewMime: mime, openedExternally: false }
  }

  const link = document.createElement('a')
  link.href = objectUrl
  link.download = record.fileName
  document.body.appendChild(link)
  link.click()
  window.setTimeout(() => {
    try {
      document.body.removeChild(link)
    } catch {}
    URL.revokeObjectURL(objectUrl)
  }, 1500)
  return { openedExternally: true }
}

export async function shareDownloadedRecord(record: DownloadedFileRecord): Promise<boolean> {
  const blob = await getDownloadedFileBlob(record.id)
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
