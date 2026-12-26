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

const INDEX_KEY = 'agencepro_downloads_index_v1'
const BLOB_PREFIX = 'agencepro_download_blob_'
const MAX_STORED_FILES = 15
const MAX_IDB_BLOB_BYTES = 28 * 1024 * 1024 // 28 Mo max par fichier en cache IndexedDB PWA

export const DOWNLOAD_EVENT_NAME = 'agencepro:download-state'
export const OPEN_DOWNLOADS_DRAWER_EVENT = 'agencepro:open-downloads-drawer'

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
  const record: DownloadedFileRecord = {
    id,
    fileName: params.fileName,
    mimeType: params.mimeType || params.blob?.type || 'application/octet-stream',
    sizeBytes: params.sizeBytes ?? params.blob?.size ?? 0,
    createdAt: new Date().toISOString(),
    displayPath: params.displayPath,
    nativeUri: params.nativeUri,
  }

  try {
    // Mettre en cache le Blob dans IndexedDB (permet d'ouvrir/repartager instantanément
    // en PWA & Capacitor même hors-ligne sans jamais passer par Chrome)
    if (params.blob && params.blob.size <= MAX_IDB_BLOB_BYTES) {
      await idbSet(`${BLOB_PREFIX}${id}`, params.blob)
    }

    const existing = (await idbGet<DownloadedFileRecord[]>(INDEX_KEY)) || []
    const next = [record, ...existing.filter((item) => item.id !== id)]
    const kept = next.slice(0, MAX_STORED_FILES)
    const evicted = next.slice(MAX_STORED_FILES)

    await idbSet(INDEX_KEY, kept)

    // Nettoyage des anciens blobs évincés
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
    detail: params.displayPath || 'Enregistré dans vos fichiers',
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

export async function getDownloadedFileBlob(id: string): Promise<Blob | null> {
  try {
    const blob = await idbGet<Blob | undefined>(`${BLOB_PREFIX}${id}`)
    return blob instanceof Blob ? blob : null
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
