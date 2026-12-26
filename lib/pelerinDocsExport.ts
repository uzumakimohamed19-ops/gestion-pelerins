import { saveAs } from 'file-saver'
import { getPassportPublicUrl } from '@/lib/hajjPassport'
import { supabase } from '@/lib/supabase'
import { saveBlobToDevice, shareBlobNatively } from '@/lib/nativeShare'
import { notifyDownloadProgress } from '@/lib/nativeDownloads'
import { hapticSuccess } from '@/lib/nativeHaptics'

const PASSPORT_BUCKET = 'passeports'

export interface PelerinExportDocItem {
  id: string
  prenom?: string | null
  nom_complet?: string | null
  document_url?: string | null
  photo_url?: string | null
}

export interface PelerinDocsExportOptions {
  includePassports: boolean
  includePhotos: boolean
  deliveryMode: 'zip' | 'direct'
  folderLayout: 'flat' | 'per_pelerin'
  /** Option transitoire : 'save' enregistre directement sans ouvrir le partage, 'share' ouvre le partage natif */
  actionMode?: 'save' | 'share'
}

export interface PelerinDocsExportResult {
  cancelled?: boolean
  modeUsed: 'zip' | 'directory' | 'direct_files'
  passportsExpected: number
  passportsExported: number
  photosExpected: number
  photosExported: number
  failedPassports: string[]
  failedPhotos: string[]
  totalWritten: number
}

export const DEFAULT_DOCS_EXPORT_OPTIONS: PelerinDocsExportOptions = {
  includePassports: true,
  includePhotos: true,
  deliveryMode: 'zip',
  folderLayout: 'flat',
}

const STORAGE_KEY = 'hajj_docs_export_options_v1'

export function loadSavedDocsExportOptions(): PelerinDocsExportOptions {
  if (typeof window === 'undefined') return { ...DEFAULT_DOCS_EXPORT_OPTIONS }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULT_DOCS_EXPORT_OPTIONS }
    const parsed = JSON.parse(raw) as Partial<PelerinDocsExportOptions>
    const includePassports = parsed.includePassports ?? true
    const includePhotos = parsed.includePhotos ?? true
    return {
      includePassports: !includePassports && !includePhotos ? true : includePassports,
      includePhotos,
      deliveryMode: parsed.deliveryMode === 'direct' ? 'direct' : 'zip',
      folderLayout: parsed.folderLayout === 'per_pelerin' ? 'per_pelerin' : 'flat',
    }
  } catch {
    return { ...DEFAULT_DOCS_EXPORT_OPTIONS }
  }
}

export function saveDocsExportOptions(opts: PelerinDocsExportOptions) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(opts))
  } catch {}
}

/**
 * Formate proprement "Prénom Nom" avec des espaces classiques :
 * - Aucun underscore "_"
 * - Aucun numéro de passeport
 * - Caractères interdits par Windows/macOS nettoyés proprement
 */
export function formatPelerinCleanName(
  prenom?: string | null,
  nomComplet?: string | null
): string {
  const combined = `${prenom || ''} ${nomComplet || ''}`
    .replace(/_/g, ' ')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!combined) return 'Pelerin'

  return combined
    .split(' ')
    .map((word) =>
      word
        .split('-')
        .map((part) =>
          part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : ''
        )
        .join('-')
    )
    .join(' ')
}

export function formatFolderOrFileSegment(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildPreviewFilenames(
  sampleName: string,
  options: PelerinDocsExportOptions
): string[] {
  const name = sampleName || 'Mohamed Kone'
  const both = options.includePassports && options.includePhotos
  const files: string[] = []
  if (options.includePassports) {
    const file = both ? `${name} - Passeport.jpg` : `${name}.jpg`
    files.push(options.folderLayout === 'per_pelerin' ? `${name}/${file}` : file)
  }
  if (options.includePhotos) {
    const file = both ? `${name} - Photo.jpg` : `${name}.jpg`
    files.push(options.folderLayout === 'per_pelerin' ? `${name}/${file}` : file)
  }
  return files
}

function extractStoragePath(rawUrl: string): string | null {
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.startsWith('data:')) return null
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return trimmed.replace(/^\/+/, '')
  }
  const marker = `/storage/v1/object/public/${PASSPORT_BUCKET}/`
  const idx = trimmed.indexOf(marker)
  if (idx !== -1) {
    return decodeURIComponent(trimmed.slice(idx + marker.length).split('?')[0])
  }
  return null
}

function detectExtension(rawUrl: string, mimeType?: string): string {
  const mime = (mimeType || '').toLowerCase()
  if (mime.includes('pdf')) return 'pdf'
  if (mime.includes('png')) return 'png'
  if (mime.includes('webp')) return 'webp'
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg'

  const cleanUrl = rawUrl.split('?')[0].toLowerCase()
  if (cleanUrl.endsWith('.pdf')) return 'pdf'
  if (cleanUrl.endsWith('.png')) return 'png'
  if (cleanUrl.endsWith('.webp')) return 'webp'
  return 'jpg'
}

function isValidDownloadedBlob(blob: Blob | null | undefined): blob is Blob {
  if (!blob || blob.size < 80) return false
  const t = (blob.type || '').toLowerCase()
  if (t.includes('text/html') || t.includes('application/json')) return false
  return true
}

/**
 * Télécharge un fichier (passeport ou photo d'identité) de façon 100 % fiable :
 * 1) Support natif des data URLs
 * 2) Téléchargement direct via Supabase Storage SDK (contourne cache CDN / CORS)
 * 3) Repli sur fetch(publicUrl, { cache: 'no-store' })
 * 4) Jusqu'à 3 tentatives automatiques avant de déclarer un échec
 */
async function downloadAssetBlobReliable(
  rawUrl: string
): Promise<{ blob: Blob; ext: string } | null> {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('data:')) {
    try {
      const res = await fetch(trimmed)
      const blob = await res.blob()
      if (isValidDownloadedBlob(blob)) {
        return { blob, ext: detectExtension(trimmed, blob.type) }
      }
    } catch {}
    return null
  }

  const storagePath = extractStoragePath(trimmed)
  const publicUrl = getPassportPublicUrl(trimmed)

  for (let attempt = 1; attempt <= 3; attempt++) {
    // Stratégie A : SDK Supabase Storage (fiable, authentifié, pas de cache stale)
    if (storagePath) {
      try {
        const { data, error } = await supabase.storage
          .from(PASSPORT_BUCKET)
          .download(storagePath)
        if (!error && isValidDownloadedBlob(data)) {
          return { blob: data, ext: detectExtension(trimmed, data.type) }
        }
      } catch {}
    }

    // Stratégie B : fetch direct sans cache
    if (publicUrl) {
      try {
        const sep = publicUrl.includes('?') ? '&' : '?'
        const bustUrl = attempt === 1 ? publicUrl : `${publicUrl}${sep}dl_retry=${attempt}_${Date.now()}`
        const res = await fetch(bustUrl, { cache: 'no-store' })
        if (res.ok) {
          const blob = await res.blob()
          if (isValidDownloadedBlob(blob)) {
            return { blob, ext: detectExtension(trimmed, blob.type) }
          }
        }
      } catch {}
    }

    if (attempt < 3) {
      await new Promise((r) => setTimeout(r, attempt * 350))
    }
  }

  return null
}

/**
 * Recharge les champs document_url et photo_url directement depuis Supabase
 * afin d'éliminer tout décalage de synchronisation locale PowerSync.
 */
async function hydrateFreshAssetUrls(
  items: PelerinExportDocItem[]
): Promise<PelerinExportDocItem[]> {
  if (items.length === 0) return items
  if (typeof navigator !== 'undefined' && !navigator.onLine) return items

  const freshMap = new Map<string, { document_url?: string | null; photo_url?: string | null }>()
  const ids = items.map((p) => p.id).filter(Boolean)

  try {
    const CHUNK = 150
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK)
      const { data, error } = await supabase
        .from('pelerins')
        .select('id, document_url, photo_url')
        .in('id', slice)
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          freshMap.set(String(row.id), {
            document_url: row.document_url,
            photo_url: row.photo_url,
          })
        }
      }
    }
  } catch {
    // Repli silencieux sur les données locales déjà chargées
  }

  return items.map((p) => {
    const fresh = freshMap.get(String(p.id))
    if (!fresh) return p
    return {
      ...p,
      document_url: fresh.document_url || p.document_url || null,
      photo_url: fresh.photo_url || p.photo_url || null,
    }
  })
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  )
}

interface ExportTask {
  pelerinName: string
  subfolder: string | null
  kind: 'passport' | 'photo'
  rawUrl: string
  bothTypesSelected: boolean
}

export async function exportPelerinDocuments(params: {
  items: PelerinExportDocItem[]
  options: PelerinDocsExportOptions
  agencyName: string
  campagneLabel: string
  onProgress?: (msg: string) => void
}): Promise<PelerinDocsExportResult> {
  const { items, options, agencyName, campagneLabel, onProgress } = params

  const emptyResult: PelerinDocsExportResult = {
    modeUsed: options.deliveryMode === 'zip' ? 'zip' : 'direct_files',
    passportsExpected: 0,
    passportsExported: 0,
    photosExpected: 0,
    photosExported: 0,
    failedPassports: [],
    failedPhotos: [],
    totalWritten: 0,
  }

  if (items.length === 0 || (!options.includePassports && !options.includePhotos)) {
    return emptyResult
  }

  // IMPORTANT : en mode direct multi-fichiers sur PC (Chrome/Edge), ouvrir le sélecteur de dossier
  // IMMÉDIATEMENT pendant le geste utilisateur (avant tout await réseau).
  const approxFileCount = items.reduce((sum, p) => {
    let n = 0
    if (options.includePassports && p.document_url) n++
    if (options.includePhotos && p.photo_url) n++
    return sum + n
  }, 0)

  let rootDirHandle: any = null
  const wantsDirectoryMode =
    options.deliveryMode === 'direct' && approxFileCount > 1 && supportsDirectoryPicker()

  if (wantsDirectoryMode) {
    try {
      const picker = (window as unknown as { showDirectoryPicker: (opts?: any) => Promise<any> })
        .showDirectoryPicker
      rootDirHandle = await picker({ mode: 'readwrite' })
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return { ...emptyResult, cancelled: true }
      }
      rootDirHandle = null
    }
  }

  onProgress?.('Vérification des passeports et photos sur le serveur...')
  const hydratedItems = await hydrateFreshAssetUrls(items)

  // Attribution de noms uniques "Prénom Nom" sans underscores ni numéro de passeport
  const usedNames = new Map<string, number>()
  const tasks: ExportTask[] = []
  let passportsExpected = 0
  let photosExpected = 0
  const bothTypes = options.includePassports && options.includePhotos

  for (const p of hydratedItems) {
    const baseName = formatPelerinCleanName(p.prenom, p.nom_complet)
    const lowerKey = baseName.toLowerCase()
    const seen = (usedNames.get(lowerKey) || 0) + 1
    usedNames.set(lowerKey, seen)
    const uniqueName = seen === 1 ? baseName : `${baseName} (${seen})`

    const subfolder = options.folderLayout === 'per_pelerin' ? uniqueName : null

    if (options.includePassports && p.document_url) {
      passportsExpected++
      tasks.push({
        pelerinName: uniqueName,
        subfolder,
        kind: 'passport',
        rawUrl: p.document_url,
        bothTypesSelected: bothTypes,
      })
    }
    if (options.includePhotos && p.photo_url) {
      photosExpected++
      tasks.push({
        pelerinName: uniqueName,
        subfolder,
        kind: 'photo',
        rawUrl: p.photo_url,
        bothTypesSelected: bothTypes,
      })
    }
  }

  if (tasks.length === 0) {
    return {
      ...emptyResult,
      passportsExpected: 0,
      photosExpected: 0,
    }
  }

  // Téléchargement fiable avec pool de 4 workers en parallèle + 3 retries par fichier
  interface DownloadedFile {
    task: ExportTask
    blob: Blob
    fileName: string
  }

  const downloaded: DownloadedFile[] = []
  const failedPassports: string[] = []
  const failedPhotos: string[] = []
  const dlTaskId = `docs_${Date.now()}`
  const progressTitle =
    options.deliveryMode === 'zip' ? 'Préparation de l’archive ZIP' : 'Téléchargement des documents'
  notifyDownloadProgress(dlTaskId, progressTitle, 5, `${tasks.length} fichier(s) à récupérer…`)
  let completed = 0
  let cursor = 0
  const CONCURRENCY = 4

  const worker = async () => {
    while (true) {
      const idx = cursor++
      if (idx >= tasks.length) break
      const task = tasks[idx]
      const res = await downloadAssetBlobReliable(task.rawUrl)
      completed++
      const pct = Math.round((completed / Math.max(tasks.length, 1)) * 72)
      const detailText = `${completed}/${tasks.length} — ${task.pelerinName}`
      notifyDownloadProgress(dlTaskId, progressTitle, pct, detailText)
      onProgress?.(
        `Récupération : ${completed}/${tasks.length} — ${task.pelerinName} (${task.kind === 'photo' ? 'Photo' : 'Passeport'})`
      )
      if (res) {
        const suffix = task.bothTypesSelected
          ? task.kind === 'photo'
            ? ' - Photo'
            : ' - Passeport'
          : ''
        const fileName = `${task.pelerinName}${suffix}.${res.ext}`
        downloaded.push({ task, blob: res.blob, fileName })
      } else if (task.kind === 'photo') {
        failedPhotos.push(task.pelerinName)
      } else {
        failedPassports.push(task.pelerinName)
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, tasks.length) }, () => worker())
  )

  const passportsExported = downloaded.filter((d) => d.task.kind === 'passport').length
  const photosExported = downloaded.filter((d) => d.task.kind === 'photo').length

  const cleanAgence = formatFolderOrFileSegment(agencyName || 'Agence')
  const cleanCampagne = formatFolderOrFileSegment(campagneLabel || 'Hajj')
  const dateStr = new Date().toISOString().slice(0, 10)
  const contentLabel =
    options.includePassports && options.includePhotos
      ? 'Passeports et Photos'
      : options.includePhotos
      ? 'Photos Identite'
      : 'Passeports'
  const rootLabel = formatFolderOrFileSegment(`${contentLabel} ${cleanAgence} ${cleanCampagne} ${dateStr}`)

  // MODE 1 : Téléchargement direct sans zipper
  if (options.deliveryMode === 'direct') {
    if (downloaded.length === 1 && !rootDirHandle) {
      const only = downloaded[0]
      if (options.actionMode === 'share') {
        await shareBlobNatively({
          blob: only.blob,
          fileName: only.fileName,
          title: only.fileName,
          text: `${only.task.pelerinName} — ${cleanAgence}`,
        })
      } else {
        await saveBlobToDevice({
          blob: only.blob,
          fileName: only.fileName,
        })
      }
      hapticSuccess()
      return {
        modeUsed: 'direct_files',
        passportsExpected,
        passportsExported,
        photosExpected,
        photosExported,
        failedPassports,
        failedPhotos,
        totalWritten: 1,
      }
    }

    if (rootDirHandle) {
      onProgress?.(`Enregistrement dans le dossier « ${rootLabel} »...`)
      const motherDir = await rootDirHandle.getDirectoryHandle(rootLabel, { create: true })
      const subDirCache = new Map<string, any>()

      for (let i = 0; i < downloaded.length; i++) {
        const item = downloaded[i]
        let targetDir = motherDir
        if (item.task.subfolder) {
          if (!subDirCache.has(item.task.subfolder)) {
            const sub = await motherDir.getDirectoryHandle(item.task.subfolder, { create: true })
            subDirCache.set(item.task.subfolder, sub)
          }
          targetDir = subDirCache.get(item.task.subfolder)
        }
        const fh = await targetDir.getFileHandle(item.fileName, { create: true })
        const writable = await fh.createWritable()
        await writable.write(item.blob)
        await writable.close()
        if (i % 5 === 0 || i === downloaded.length - 1) {
          onProgress?.(`Écriture dans le dossier : ${i + 1}/${downloaded.length}`)
        }
      }

      return {
        modeUsed: 'directory',
        passportsExpected,
        passportsExported,
        photosExpected,
        photosExported,
        failedPassports,
        failedPhotos,
        totalWritten: downloaded.length,
      }
    }

    // Repli sans ZIP (mobile / Firefox / Safari) : enregistrement direct fichier par fichier
    for (let i = 0; i < downloaded.length; i++) {
      const item = downloaded[i]
      onProgress?.(`Enregistrement direct : ${i + 1}/${downloaded.length} — ${item.fileName}`)
      await saveBlobToDevice({ blob: item.blob, fileName: item.fileName })
      if (i < downloaded.length - 1) {
        await new Promise((r) => setTimeout(r, 240))
      }
    }
    hapticSuccess()

    return {
      modeUsed: 'direct_files',
      passportsExpected,
      passportsExported,
      photosExpected,
      photosExported,
      failedPassports,
      failedPhotos,
      totalWritten: downloaded.length,
    }
  }

  // MODE 2 : Archive ZIP
  onProgress?.("Création de l'archive ZIP en cours...")
  notifyDownloadProgress(dlTaskId, 'Compression de l’archive ZIP', 78, `${downloaded.length} document(s)…`)
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()

  for (const item of downloaded) {
    if (item.task.subfolder) {
      const folder = zip.folder(item.task.subfolder)
      folder?.file(item.fileName, item.blob)
    } else {
      // Tout directement à la racine du dossier mère ZIP !
      zip.file(item.fileName, item.blob)
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' }, (meta) => {
    const pct = 78 + Math.round((meta.percent / 100) * 20)
    notifyDownloadProgress(dlTaskId, 'Compression de l’archive ZIP', Math.min(98, pct), `${Math.round(meta.percent)}%`)
  })
  const zipFileName = `${rootLabel}.zip`
  if (options.actionMode === 'share') {
    await shareBlobNatively({
      blob: zipBlob,
      fileName: zipFileName,
      title: rootLabel,
      text: `${downloaded.length} document(s) — ${cleanAgence}`,
      mimeType: 'application/zip',
    })
  } else {
    await saveBlobToDevice({
      blob: zipBlob,
      fileName: zipFileName,
      mimeType: 'application/zip',
      taskId: dlTaskId,
    })
  }
  hapticSuccess()

  return {
    modeUsed: 'zip',
    passportsExpected,
    passportsExported,
    photosExpected,
    photosExported,
    failedPassports,
    failedPhotos,
    totalWritten: downloaded.length,
  }
}
