'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileArchive,
  FileSpreadsheet,
  FileText,
  FolderDown,
  Image as ImageIcon,
  Loader2,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import {
  clearDownloadedFiles,
  deleteDownloadedFile,
  DOWNLOAD_EVENT_NAME,
  formatFileSize,
  listDownloadedFiles,
  OPEN_DOWNLOADS_DRAWER_EVENT,
  type ActiveDownloadTask,
  type DownloadedFileRecord,
} from '@/lib/nativeDownloads'
import {
  exportDownloadedRecordToDevice,
  openDownloadedRecord,
  shareDownloadedRecord,
} from '@/lib/nativeShare'
import NativePdfCanvasViewer from '@/components/NativePdfCanvasViewer'
import { hapticImpact, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { NativeSheetGrabber, useNativeSheetSwipe } from '@/components/ui/NativeBottomSheet'

function getFileTypeMeta(fileName: string, mimeType: string) {
  const lowerName = (fileName || '').toLowerCase()
  const lowerMime = (mimeType || '').toLowerCase()
  if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) {
    return { badge: 'PDF', icon: FileText }
  }
  if (lowerMime.includes('zip') || lowerName.endsWith('.zip')) {
    return { badge: 'ZIP', icon: FileArchive }
  }
  if (lowerMime.includes('sheet') || lowerMime.includes('excel') || lowerName.endsWith('.xlsx')) {
    return { badge: 'XLSX', icon: FileSpreadsheet }
  }
  if (lowerMime.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/.test(lowerName)) {
    return { badge: 'IMG', icon: ImageIcon }
  }
  return { badge: 'DOC', icon: Download }
}

function formatRelativeTime(iso: string): string {
  try {
    const diffMs = Date.now() - new Date(iso).getTime()
    const mins = Math.floor(diffMs / 60000)
    if (mins < 1) return 'À l’instant'
    if (mins < 60) return `Il y a ${mins} min`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24) return `Il y a ${hrs} h`
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })
  } catch {
    return ''
  }
}

/**
 * Centre de téléchargement natif unifié (Capacitor Android/iOS + PWA) :
 * 1. Pilule temps réel en haut d'écran (progression 0-100 % -> boutons Ouvrir & Partager)
 * 2. Tiroir « Mes téléchargements » (60 FPS GPU) pour rouvrir/partager les fichiers récents sans Chrome
 * 3. Visionneuse intégrée (PDF / Image) sur PWA.
 */
export default function NativeDownloadCenter() {
  const [activeTask, setActiveTask] = useState<ActiveDownloadTask | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [records, setRecords] = useState<DownloadedFileRecord[]>([])
  const [loadingList, setLoadingList] = useState(false)
  const [preview, setPreview] = useState<{
    url: string
    blob?: Blob
    mime: string
    fileName: string
    record: DownloadedFileRecord
  } | null>(null)

  const autoDismissRef = useRef<number | null>(null)

  const closePreview = useCallback(() => {
    setPreview((prev) => {
      if (prev?.url) {
        try {
          URL.revokeObjectURL(prev.url)
        } catch {}
      }
      return null
    })
  }, [])

  const refreshRecords = useCallback(async () => {
    setLoadingList(true)
    const list = await listDownloadedFiles()
    setRecords(list)
    setLoadingList(false)
  }, [])

  useRegisterBackOverlay(Boolean(preview), closePreview)
  useRegisterBackOverlay(drawerOpen, () => setDrawerOpen(false))
  useLockBodyScroll(drawerOpen || Boolean(preview))

  const drawerSwipe = useNativeSheetSwipe({
    open: drawerOpen,
    onClose: () => setDrawerOpen(false),
  })

  useEffect(() => {
    if (typeof window === 'undefined') return

    const onDownloadEvent = (e: Event) => {
      const task = (e as CustomEvent<ActiveDownloadTask>).detail
      if (!task) return

      setActiveTask(task)

      if (autoDismissRef.current !== null) {
        window.clearTimeout(autoDismissRef.current)
        autoDismissRef.current = null
      }

      if (task.status === 'done') {
        hapticSuccess()
        void listDownloadedFiles().then(setRecords)
        autoDismissRef.current = window.setTimeout(() => {
          setActiveTask((curr) => (curr?.id === task.id ? null : curr))
        }, 9000)
      } else if (task.status === 'error') {
        autoDismissRef.current = window.setTimeout(() => {
          setActiveTask((curr) => (curr?.id === task.id ? null : curr))
        }, 6000)
      }
    }

    const onOpenDrawer = () => {
      void refreshRecords()
      setDrawerOpen(true)
    }

    window.addEventListener(DOWNLOAD_EVENT_NAME, onDownloadEvent)
    window.addEventListener(OPEN_DOWNLOADS_DRAWER_EVENT, onOpenDrawer)

    return () => {
      if (autoDismissRef.current !== null) window.clearTimeout(autoDismissRef.current)
      window.removeEventListener(DOWNLOAD_EVENT_NAME, onDownloadEvent)
      window.removeEventListener(OPEN_DOWNLOADS_DRAWER_EVENT, onOpenDrawer)
    }
  }, [refreshRecords])

  const handleOpenRecord = async (record: DownloadedFileRecord) => {
    hapticTap()
    try {
      const res = await openDownloadedRecord(record)
      if (res.previewUrl) {
        setDrawerOpen(false)
        setActiveTask(null)
        setPreview({
          url: res.previewUrl,
          blob: res.previewBlob,
          mime: res.previewMime || record.mimeType,
          fileName: record.fileName,
          record,
        })
      } else if (!res.openedExternally) {
        nativeToast('Fichier indisponible dans le cache local', 'error')
      }
    } catch {
      nativeToast("Impossible d'ouvrir ce fichier", 'error')
    }
  }

  const handleSaveToDevice = async (record: DownloadedFileRecord) => {
    hapticImpact('light')
    const ok = await exportDownloadedRecordToDevice(record)
    if (ok) {
      nativeToast('Exporté vers les fichiers de l’appareil', 'success')
    } else {
      nativeToast('Fichier indisponible dans le cache local', 'error')
    }
  }

  const handleShareRecord = async (record: DownloadedFileRecord) => {
    hapticImpact('light')
    const ok = await shareDownloadedRecord(record)
    if (!ok) {
      nativeToast('Partage annulé ou indisponible', 'info')
    }
  }

  const handleDeleteRecord = async (id: string) => {
    hapticTap()
    const next = await deleteDownloadedFile(id)
    setRecords(next)
  }

  const handleClearAll = async () => {
    hapticImpact('medium')
    await clearDownloadedFiles()
    setRecords([])
  }

  return (
    <>
      {/* 1. PILULE DE TÉLÉCHARGEMENT EN TEMPS RÉEL (Capacitor & PWA) */}
      {activeTask && (
        <div
          className="fixed left-3 right-3 sm:left-auto sm:right-5 sm:w-[390px] z-[100012] animate-in fade-in slide-in-from-top-3 duration-200"
          style={{ top: 'max(0.75rem, calc(env(safe-area-inset-top) + 0.35rem))' }}
          role="status"
          aria-live="polite"
        >
          <div className="bg-slate-900 dark:bg-[#161920] text-white border border-white/12 dark:border-[#242935] rounded-2xl p-3.5 shadow-2xl space-y-2.5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                {activeTask.status === 'progress' ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : activeTask.status === 'done' ? (
                  <CheckCircle2 size={17} className="text-blue-400" />
                ) : (
                  <AlertCircle size={17} className="text-rose-400" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black tracking-tight text-white truncate">
                    {activeTask.status === 'progress'
                      ? activeTask.label
                      : activeTask.status === 'done'
                        ? 'Fichier téléchargé'
                        : 'Échec du téléchargement'}
                  </p>
                  {activeTask.status === 'progress' && (
                    <span className="text-[11px] font-mono font-black text-blue-400 tabular-nums shrink-0">
                      {activeTask.percent}%
                    </span>
                  )}
                </div>

                <p className="text-[11px] font-medium text-slate-300 truncate mt-0.5">
                  {activeTask.status === 'done'
                    ? `${activeTask.label}${activeTask.record?.sizeBytes ? ` • ${formatFileSize(activeTask.record.sizeBytes)}` : ''}`
                    : activeTask.status === 'error'
                      ? activeTask.error || 'Une erreur est survenue.'
                      : activeTask.detail || 'Préparation en cours…'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setActiveTask(null)
                }}
                aria-label="Fermer"
                className="w-7 h-7 rounded-full bg-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 active:scale-90 transition cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            {activeTask.status === 'progress' && (
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-500 transition-[width] duration-150"
                  style={{ width: `${Math.max(6, activeTask.percent)}%` }}
                />
              </div>
            )}

            {activeTask.status === 'done' && activeTask.record && (
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleOpenRecord(activeTask.record!)}
                  className="flex-1 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                >
                  <ExternalLink size={14} />
                  <span>Ouvrir</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareRecord(activeTask.record!)}
                  className="h-9 px-3.5 rounded-xl bg-white/12 hover:bg-white/18 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
                >
                  <Share2 size={14} />
                  <span>Partager</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticTap()
                    setActiveTask(null)
                    void refreshRecords()
                    setDrawerOpen(true)
                  }}
                  aria-label="Voir tous les téléchargements"
                  className="w-9 h-9 rounded-xl bg-white/10 text-slate-200 flex items-center justify-center active:scale-90 transition cursor-pointer shrink-0"
                >
                  <FolderDown size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. TIROIR « MES TÉLÉCHARGEMENTS » (60 FPS GPU SWIPE) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[100008] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            ref={drawerSwipe.backdropRef}
            onClick={drawerSwipe.closeWithAnimation}
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-xs animate-in fade-in duration-150"
          />
          <div
            ref={drawerSwipe.sheetRef}
            {...drawerSwipe.swipeHandlers}
            onClick={(e) => e.stopPropagation()}
            style={{ willChange: 'transform' }}
            className="relative z-10 w-full sm:max-w-md bg-white dark:bg-[#161920] rounded-t-[2rem] sm:rounded-3xl border border-slate-200/80 dark:border-[#242935] shadow-2xl max-h-[84dvh] flex flex-col animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
          >
            <NativeSheetGrabber grabberRef={drawerSwipe.grabberRef} className="sm:hidden" />

            <div
              data-sheet-handle="true"
              className="px-5 pt-2 sm:pt-5 pb-3.5 border-b border-slate-100 dark:border-[#222733] flex items-center justify-between gap-3 shrink-0"
            >
              <div className="min-w-0">
                <h2 className="text-base font-black text-slate-900 dark:text-[#F1F5F9] tracking-tight">
                  Mes téléchargements
                </h2>
                <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
                  PDF, ZIP et Excel enregistrés dans l’application
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {records.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-[11px] font-bold text-slate-500 dark:text-[#9AA3B2] active:scale-95 transition cursor-pointer"
                  >
                    Vider
                  </button>
                )}
                <button
                  type="button"
                  onClick={drawerSwipe.closeWithAnimation}
                  aria-label="Fermer"
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#1E222B] text-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain">
              {loadingList ? (
                <div className="py-12 flex items-center justify-center">
                  <Loader2 size={22} className="animate-spin text-blue-600" />
                </div>
              ) : records.length === 0 ? (
                <div className="py-12 px-6 text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#1E222B] text-slate-400 flex items-center justify-center mx-auto">
                    <FolderDown size={22} />
                  </div>
                  <p className="text-sm font-black text-slate-800 dark:text-[#F1F5F9]">
                    Aucun fichier récent
                  </p>
                  <p className="text-xs font-medium text-slate-400 leading-relaxed">
                    Vos listes PDF, archives ZIP et exports Excel apparaîtront ici dès que vous les téléchargerez.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#222733]">
                  {records.map((rec) => {
                    const meta = getFileTypeMeta(rec.fileName, rec.mimeType)
                    const Icon = meta.icon
                    return (
                      <div key={rec.id} className="px-5 py-3.5 flex items-center gap-3">
                        <Icon
                          size={20}
                          strokeWidth={1.6}
                          className="text-blue-600 dark:text-[#60A5FA] shrink-0"
                        />

                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-900 dark:text-[#F1F5F9] truncate">
                            {rec.fileName}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-400 mt-0.5 truncate">
                            {meta.badge} • {formatFileSize(rec.sizeBytes)} • {formatRelativeTime(rec.createdAt)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleOpenRecord(rec)}
                            className="h-8 px-3 rounded-xl bg-blue-600 text-white text-[11px] font-bold active:scale-95 transition cursor-pointer"
                          >
                            Ouvrir
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleShareRecord(rec)}
                            aria-label="Partager"
                            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#CBD5E1] flex items-center justify-center active:scale-90 transition cursor-pointer"
                          >
                            <Share2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveToDevice(rec)}
                            aria-label="Enregistrer sur l'appareil"
                            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#CBD5E1] flex items-center justify-center active:scale-90 transition cursor-pointer"
                          >
                            <Download size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteRecord(rec.id)}
                            aria-label="Retirer de la liste"
                            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-400 hover:text-rose-500 flex items-center justify-center active:scale-90 transition cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div
              className="px-5 pt-3 border-t border-slate-100 dark:border-[#222733] bg-white dark:bg-[#161920] shrink-0"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={drawerSwipe.closeWithAnimation}
                className="w-full h-11 rounded-2xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#242935] text-slate-700 dark:text-[#CBD5E1] font-bold text-xs inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
              >
                <X size={15} />
                <span>Fermer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. VISIONNEUSE INTÉGRÉE PWA (PDF CANVAS HD & IMAGES SANS QUITTER L'APPLI) */}
      {preview && (
        <div className="fixed inset-0 z-[100015] bg-slate-950 flex flex-col animate-in fade-in duration-150">
          <div
            className="px-4 pb-3 bg-slate-900 border-b border-white/10 flex items-center justify-between gap-2.5 shrink-0"
            style={{ paddingTop: 'max(0.85rem, calc(env(safe-area-inset-top) + 0.45rem))' }}
          >
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">{preview.fileName}</p>
              <p className="text-[10px] font-medium text-slate-400">
                Lecteur intégré • {formatFileSize(preview.record.sizeBytes)}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleSaveToDevice(preview.record)}
                aria-label="Enregistrer sur l'appareil"
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 flex items-center justify-center active:scale-90 transition cursor-pointer"
              >
                <Download size={15} />
              </button>
              <button
                type="button"
                onClick={() => void handleShareRecord(preview.record)}
                className="h-9 px-3 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
              >
                <Share2 size={14} />
                <span>Partager</span>
              </button>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Fermer l'aperçu"
                className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center active:scale-90 transition cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {preview.mime.startsWith('image/') ? (
            <div className="flex-1 overflow-auto flex items-center justify-center p-3 sm:p-5">
              <img
                src={preview.url}
                alt={preview.fileName}
                className="max-w-full max-h-full object-contain rounded-xl"
              />
            </div>
          ) : preview.blob && (preview.mime.includes('pdf') || preview.fileName.toLowerCase().endsWith('.pdf')) ? (
            <NativePdfCanvasViewer
              blob={preview.blob}
              fileName={preview.fileName}
              onShare={() => void handleShareRecord(preview.record)}
              onSaveToDevice={() => void handleSaveToDevice(preview.record)}
            />
          ) : (
            <div className="flex-1 overflow-auto flex items-center justify-center p-2 sm:p-4">
              <iframe
                src={preview.url}
                title={preview.fileName}
                className="w-full h-full rounded-xl bg-white border-0"
              />
            </div>
          )}
        </div>
      )}
    </>
  )
}
