'use client'

import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { saveAs } from 'file-saver'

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
 * Partage un fichier (PDF, ZIP, image) en 1 clic vers WhatsApp / Fichiers / Mail
 * sur Android/iOS (Capacitor ou PWA mobile), avec repli automatique sur téléchargement classique.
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
      // Repli téléchargement si le partage natif échoue
      saveAs(blob, safeName)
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

  // 3. Repli PC / navigateur sans Web Share fichiers
  saveAs(blob, safeName)
  return 'downloaded'
}

/**
 * Enregistre directement le fichier (PDF, ZIP, image) sur le téléphone ou l'ordinateur
 * SANS ouvrir la feuille de partage et SANS lancer d'impression.
 */
export async function saveBlobToDevice({
  blob,
  fileName,
  mimeType,
}: {
  blob: Blob
  fileName: string
  mimeType?: string
}): Promise<{ savedPath?: string }> {
  const safeName = sanitizeCacheFileName(fileName)
  const resolvedType = mimeType || blob.type || 'application/octet-stream'

  // 1. Mode App Native (Android APK / iOS via Capacitor) -> Documents/AgencePro/
  if (Capacitor.isNativePlatform()) {
    try {
      const base64Data = await blobToBase64(blob)
      const relativePath = `AgencePro/${safeName}`
      const written = await Filesystem.writeFile({
        path: relativePath,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      })
      return { savedPath: written.uri || `Documents/${relativePath}` }
    } catch {
      // Repli vers téléchargement WebView si permissions Documents indisponibles
    }
  }

  // 2. Mode Web / PWA mobile (Chrome Android, Safari iOS, PC) -> Téléchargement direct dans Téléchargements/Fichiers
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
    return {}
  } catch {
    saveAs(blob, safeName)
    return {}
  }
}
