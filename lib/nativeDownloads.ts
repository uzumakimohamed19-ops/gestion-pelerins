'use client'

import { get as idbGet, set as idbSet } from 'idb-keyval'

export interface DownloadedFileRecord {
  id: string
  fileName: string
  mimeType: string
  sizeBytes: number
  createdAt: string
  displayPath?: string
  nativeUri?: string
}

export interface ActiveDownloadTask {
  id: string
  label: string
  percent: number
  detail?: string
  status: 'progress' | 'done' | 'error'
  record?: DownloadedFileRecord
  error?: string
}

interface StoredFilePayload {
  buffer: ArrayBuffer
  mimeType: string
}

const INDEX_KEY = 'agencepro_downloads_index_v1'
const BLOB_PREFIX = 'agencepro_download_blob_'
const MAX_STORED_FILES = 20
const MAX_IDB_BLOB_BYTES = 30 * 1024 * 1024 // 30 Mo max par fichier en cache IndexedDB PWA

export const DOWNLOAD_EVENT_NAME = 'agencepro:download-state'
export const OPEN_DOWNLOADS_DRAWER_EVENT = 'agencepro:open-downloads-drawer'

function inferMimeType(fileName: string, fallback?: string): string {
  if (fallback && fallback !== 'application/octet-stream') return fallback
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
  return fallback || 'application/octet-stream'
}

function emitDownloadEvent(task: ActiveDownloadTask) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ActiveDownloadTask>(DOWNLOAD_EVENT_NAME, { detail: task }))
}

export function openDownloadsDrawer(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(OPEN_DOWNLOADS_DRAWER_EVENT))
}

export function notifyDownloadProgress(
  id: string,
  label: string,
  percent: number,
  detail?: string
): void {
  emitDownloadEvent({
    id,
    label,
    percent: Math.max(0, Math.min(100, Math.round(percent))),
    detail,
    status: 'progress',
  })
}

export function notifyDownloadError(id: string, label: string, error: string): void {
  emitDownloadEvent({
    id,
    label,
    percent: 0,
    status: 'error',
    error,
  })
}

/**
 * Enregistre le fichier téléchargé dans l'historique local de l'app (Capacitor & PWA)
 * en ArrayBuffer (100 % fiable sur iOS Safari PWA + Android Chrome PWA)
 * et affiche immédiatement la pilule native « Ouvrir / Partager ».
 */
export async function recordCompletedDownload(params: {
  id?: string
  fileName: string
  mimeType: string
  blob?: Blob
  sizeBytes?: number
  displayPath?: string
  nativeUri?: string
}): Promise<DownloadedFileRecord> {
  const id = params.id || `dl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  const resolvedMime = inferMimeType(params.fileName, params.mimeType || params.blob?.type)
  const record: DownloadedFileRecord = {
    id,
    fileName: params.fileName,
    mimeType: resolvedMime,
    sizeBytes: params.sizeBytes ?? params.blob?.size ?? 0,
    createdAt: new Date().toISOString(),
    displayPath: params.displayPath,
    nativeUri: params.nativeUri,
  }

  try {
    if (params.blob && params.blob.size <= MAX_IDB_BLOB_BYTES) {
      // Stocker en ArrayBuffer + mimeType évite les bugs de sérialisation Blob sur iOS Safari PWA
      const buffer = await params.blob.arrayBuffer()
      const payload: StoredFilePayload = { buffer, mimeType: resolvedMime }
      await idbSet(`${BLOB_PREFIX}${id}`, payload)
    }

    const existing = (await idbGet<DownloadedFileRecord[]>(INDEX_KEY)) || []
    const next = [record, ...existing.filter((item) => item.id !== id)]
    const kept = next.slice(0, MAX_STORED_FILES)
    const evicted = next.slice(MAX_STORED_FILES)

    await idbSet(INDEX_KEY, kept)

    for (const old of evicted) {
      void idbSet(`${BLOB_PREFIX}${old.id}`, undefined).catch(() => {})
    }
  } catch {
    // Quota IndexedDB atteint : on affiche quand même la carte de succès
  }

  emitDownloadEvent({
    id,
    label: params.fileName,
    percent: 100,
    detail: params.displayPath || 'Enregistré dans Mes téléchargements',
    status: 'done',
    record,
  })

  return record
}

export async function listDownloadedFiles(): Promise<DownloadedFileRecord[]> {
  try {
    return (await idbGet<DownloadedFileRecord[]>(INDEX_KEY)) || []
  } catch {
    return []
  }
}

export async function getDownloadedFileBlob(
  id: string,
  fallbackMime?: string,
  fileName?: string
): Promise<Blob | null> {
  try {
    const stored = await idbGet<StoredFilePayload | Blob | ArrayBuffer | undefined>(
      `${BLOB_PREFIX}${id}`
    )
    if (!stored) return null

    if (stored instanceof Blob) {
      const mime = inferMimeType(fileName || '', stored.type || fallbackMime)
      return stored.type === mime ? stored : new Blob([stored], { type: mime })
    }

    if (stored instanceof ArrayBuffer) {
      const mime = inferMimeType(fileName || '', fallbackMime)
      return new Blob([stored], { type: mime })
    }

    if (typeof stored === 'object' && 'buffer' in stored && stored.buffer instanceof ArrayBuffer) {
      const mime = inferMimeType(fileName || '', stored.mimeType || fallbackMime)
      return new Blob([stored.buffer], { type: mime })
    }

    return null
  } catch {
    return null
  }
}

export async function deleteDownloadedFile(id: string): Promise<DownloadedFileRecord[]> {
  try {
    const existing = (await idbGet<DownloadedFileRecord[]>(INDEX_KEY)) || []
    const next = existing.filter((item) => item.id !== id)
    await idbSet(INDEX_KEY, next)
    await idbSet(`${BLOB_PREFIX}${id}`, undefined)
    return next
  } catch {
    return []
  }
}

export async function clearDownloadedFiles(): Promise<void> {
  try {
    const existing = (await idbGet<DownloadedFileRecord[]>(INDEX_KEY)) || []
    await idbSet(INDEX_KEY, [])
    for (const item of existing) {
      void idbSet(`${BLOB_PREFIX}${item.id}`, undefined).catch(() => {})
    }
  } catch {
    // ignore
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
}
