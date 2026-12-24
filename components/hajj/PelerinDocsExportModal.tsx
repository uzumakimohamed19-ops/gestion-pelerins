'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Camera,
  Check,
  Download,
  FileCheck2,
  Folder,
  FolderArchive,
  FolderTree,
  Layers,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  DEFAULT_DOCS_EXPORT_OPTIONS,
  buildPreviewFilenames,
  formatPelerinCleanName,
  loadSavedDocsExportOptions,
  saveDocsExportOptions,
  supportsDirectoryPicker,
  type PelerinDocsExportOptions,
  type PelerinExportDocItem,
} from '@/lib/pelerinDocsExport'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { NativeSheetGrabber, useNativeSheetSwipe } from '@/components/ui/NativeBottomSheet'

export interface PelerinDocsExportModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (options: PelerinDocsExportOptions) => void
  items: PelerinExportDocItem[]
  campagneLabel?: string
  nomAgence?: string
  busy?: boolean
}

export function PelerinDocsExportModal({
  isOpen,
  onClose,
  onConfirm,
  items,
  campagneLabel,
  nomAgence,
  busy = false,
}: PelerinDocsExportModalProps) {
  const [mounted, setMounted] = useState(false)
  const [opts, setOpts] = useState<PelerinDocsExportOptions>(DEFAULT_DOCS_EXPORT_OPTIONS)

  useEffect(() => {
    setMounted(true)
  }, [])

  useRegisterBackOverlay(isOpen && !busy, onClose)
  useLockBodyScroll(isOpen)
  const { sheetRef, backdropRef, grabberRef, closeWithAnimation, swipeHandlers } =
    useNativeSheetSwipe({
      open: isOpen && !busy,
      onClose,
    })

  useEffect(() => {
    if (isOpen) {
      setOpts(loadSavedDocsExportOptions())
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, busy, onClose])

  const counts = useMemo(() => {
    let passports = 0
    let photos = 0
    for (const p of items) {
      if (p.document_url) passports++
      if (p.photo_url) photos++
    }
    return { passports, photos }
  }, [items])

  const sampleName = useMemo(() => {
    const first = items[0]
    return first ? formatPelerinCleanName(first.prenom, first.nom_complet) : 'Mohamed Kone'
  }, [items])

  const previewPaths = useMemo(
    () => buildPreviewFilenames(sampleName, opts),
    [sampleName, opts]
  )

  if (!isOpen || !mounted) return null

  const canDirectFolder = supportsDirectoryPicker()
  const totalSelectedFiles =
    (opts.includePassports ? counts.passports : 0) +
    (opts.includePhotos ? counts.photos : 0)
  const nothingSelected = !opts.includePassports && !opts.includePhotos

  const handleConfirm = (actionMode: 'save' | 'share' = 'save') => {
    if (nothingSelected || busy) return
    hapticImpact('light')
    saveDocsExportOptions(opts)
    onConfirm({ ...opts, actionMode })
  }

  const content = (
    <div className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        ref={backdropRef}
        onClick={() => !busy && closeWithAnimation()}
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150"
      />
      <div
        ref={sheetRef}
        {...swipeHandlers}
        style={{ willChange: 'transform' }}
        className="relative z-10 bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div data-sheet-handle="true" className="sm:hidden bg-slate-900">
          <NativeSheetGrabber grabberRef={grabberRef} className="!pt-2 !pb-1" />
        </div>
        {/* En-tête */}
        <div data-sheet-handle="true" className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <FolderArchive size={19} className="text-blue-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black leading-tight truncate">
                Exporter Passeports &amp; Photos
              </h3>
              <p className="text-[11px] text-slate-300 font-semibold truncate mt-0.5">
                {items.length} pèlerin(s)
                {campagneLabel ? ` • ${campagneLabel}` : ''}
                {nomAgence ? ` • ${nomAgence}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        {/* Corps scrollable */}
        <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4">
          {/* 1. Contenu à inclure */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              1. Documents à inclure
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setOpts((prev) => ({ ...prev, includePassports: !prev.includePassports }))
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-start justify-between gap-2.5 ${
                  opts.includePassports
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <FileCheck2
                    size={16}
                    className={`mt-0.5 shrink-0 ${
                      opts.includePassports ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900">Passeports</p>
                    <p className="text-[11px] font-bold text-slate-500 mt-0.5 tabular-nums">
                      {counts.passports} associé(s)
                    </p>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                    opts.includePassports
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  {opts.includePassports && <Check size={12} strokeWidth={3} />}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setOpts((prev) => ({ ...prev, includePhotos: !prev.includePhotos }))
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-start justify-between gap-2.5 ${
                  opts.includePhotos
                    ? 'border-emerald-600 bg-emerald-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Camera
                    size={16}
                    className={`mt-0.5 shrink-0 ${
                      opts.includePhotos ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900">Photos d&apos;identité</p>
                    <p className="text-[11px] font-bold text-emerald-700 mt-0.5 tabular-nums">
                      {counts.photos} associée(s)
                    </p>
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                    opts.includePhotos
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  {opts.includePhotos && <Check size={12} strokeWidth={3} />}
                </span>
              </button>
            </div>

            {opts.includePhotos && (
              <div className="mt-2 flex items-center gap-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3 py-2 text-[11px] font-semibold text-emerald-900">
                <ShieldCheck size={14} className="text-emerald-600 shrink-0" />
                <span>
                  Vérification serveur + 3 tentatives automatiques : chaque photo ID associée est obligatoirement incluse.
                </span>
              </div>
            )}
          </div>

          {/* 2. Mode de téléchargement : ZIP ou Sans zipper */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              2. Format de téléchargement
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setOpts((prev) => ({ ...prev, deliveryMode: 'zip' }))
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  opts.deliveryMode === 'zip'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FolderArchive
                    size={16}
                    className={opts.deliveryMode === 'zip' ? 'text-blue-600' : 'text-slate-400'}
                  />
                  <span className="text-xs font-extrabold text-slate-900">Archive ZIP</span>
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1 leading-snug">
                  Un seul fichier <code>.zip</code> prêt à envoyer
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setOpts((prev) => ({ ...prev, deliveryMode: 'direct' }))
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  opts.deliveryMode === 'direct'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Download
                    size={16}
                    className={opts.deliveryMode === 'direct' ? 'text-blue-600' : 'text-slate-400'}
                  />
                  <span className="text-xs font-extrabold text-slate-900">Sans zipper</span>
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1 leading-snug">
                  {totalSelectedFiles <= 1
                    ? 'Téléchargement direct du fichier'
                    : canDirectFolder
                    ? 'Écrit directement dans un dossier sur votre PC'
                    : 'Télécharge chaque fichier directement'}
                </p>
              </button>
            </div>
          </div>

          {/* 3. Organisation : Tout ensemble dans le dossier mère OU Sous-dossier par pèlerin */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              3. Organisation des dossiers
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setOpts((prev) => ({ ...prev, folderLayout: 'flat' }))
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  opts.folderLayout === 'flat'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Layers
                    size={16}
                    className={opts.folderLayout === 'flat' ? 'text-blue-600' : 'text-slate-400'}
                  />
                  <span className="text-xs font-extrabold text-slate-900">
                    Tout dans le même dossier
                  </span>
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1 leading-snug">
                  Tous les passeports et photos directement visibles ensemble dans le dossier mère.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  setOpts((prev) => ({ ...prev, folderLayout: 'per_pelerin' }))
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                  opts.folderLayout === 'per_pelerin'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FolderTree
                    size={16}
                    className={
                      opts.folderLayout === 'per_pelerin' ? 'text-blue-600' : 'text-slate-400'
                    }
                  />
                  <span className="text-xs font-extrabold text-slate-900">
                    Un sous-dossier par pèlerin
                  </span>
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1 leading-snug">
                  Crée un sous-dossier « Prénom Nom » contenant les fichiers de chaque pèlerin.
                </p>
              </button>
            </div>
          </div>

          {/* Aperçu concret du nommage sans "_" ni N° passeport */}
          {previewPaths.length > 0 && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                <Folder size={12} className="text-slate-500" />
                Aperçu du nommage (sans « _ » ni n° de passeport)
              </p>
              <div className="space-y-1 font-mono text-[11px] font-semibold text-slate-700">
                {previewPaths.map((p) => (
                  <div key={p} className="truncate">
                    • {p}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Pied de modale : Enregistrer direct (téléphone/PC) OU Partager */}
        <div className="px-4 sm:px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-100 bg-slate-50/70 space-y-2 shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={nothingSelected || busy}
              onClick={() => handleConfirm('save')}
              className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              {opts.deliveryMode === 'zip' ? <FolderArchive size={15} /> : <Download size={15} />}
              <span>
                {opts.deliveryMode === 'zip' ? 'Enregistrer ZIP' : 'Enregistrer'}
              </span>
            </button>
            <button
              type="button"
              disabled={nothingSelected || busy}
              onClick={() => handleConfirm('share')}
              className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Share2 size={15} />
              <span>Partager</span>
            </button>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              hapticTap()
              closeWithAnimation()
            }}
            className="w-full h-11 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-extrabold hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
          >
            <X size={14} />
            <span>Fermer</span>
          </button>
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
