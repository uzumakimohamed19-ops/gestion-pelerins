'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Building2,
  Calendar,
  Camera,
  Check,
  CreditCard,
  Download,
  FileCheck2,
  FileText,
  Hash,
  Hotel,
  Phone,
  Printer,
  Share2,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react'
import {
  DEFAULT_PELERIN_PDF_OPTIONS,
  loadSavedPdfOptions,
  savePdfOptions,
  type PelerinPdfOptions,
} from '@/lib/pelerinListPdf'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { NativeSheetGrabber, useNativeSheetSwipe } from '@/components/ui/NativeBottomSheet'

export interface PelerinPdfModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: (options: PelerinPdfOptions) => void
  title: string
  count: number
  campagneLabel?: string
  nomAgence?: string
  canViewAmounts?: boolean
}

export function PelerinPdfModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  count,
  campagneLabel,
  nomAgence,
  canViewAmounts = true,
}: PelerinPdfModalProps) {
  const [mounted, setMounted] = useState(false)
  const [opts, setOpts] = useState<PelerinPdfOptions>(DEFAULT_PELERIN_PDF_OPTIONS)

  useEffect(() => {
    setMounted(true)
  }, [])

  useRegisterBackOverlay(isOpen, onClose)
  useLockBodyScroll(isOpen)
  const { sheetRef, backdropRef, grabberRef, closeWithAnimation, swipeHandlers } =
    useNativeSheetSwipe({ open: isOpen, onClose })

  useEffect(() => {
    if (isOpen) {
      setOpts(loadSavedPdfOptions(canViewAmounts))
    }
  }, [isOpen, canViewAmounts])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen || !mounted) return null

  const toggle = (key: keyof PelerinPdfOptions) => {
    hapticTap()
    setOpts((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      // Règle stricte : si données financières décochées, statut de paiement forcé à false
      if (key === 'includeFinance' && !next.includeFinance) {
        next.includePaymentStatus = false
      }
      if (key === 'includeFinance' && next.includeFinance) {
        next.includePaymentStatus = true
      }
      return next
    })
  }

  const applyPreset = (preset: 'officielle' | 'photos' | 'financiere') => {
    hapticTap()
    if (preset === 'officielle') {
      setOpts({
        includePhotos: false,
        includePassport: true,
        includePhone: true,
        includeAgency: true,
        includeDossierStatus: true,
        includeReference: false,
        includeBirthDate: true,
        includeHotels: false,
        includeFinance: false,
        includePaymentStatus: false,
        orientation: 'auto',
      })
    } else if (preset === 'photos') {
      setOpts({
        includePhotos: true,
        includePassport: true,
        includePhone: true,
        includeAgency: false,
        includeDossierStatus: false,
        includeReference: false,
        includeBirthDate: true,
        includeHotels: false,
        includeFinance: false,
        includePaymentStatus: false,
        orientation: 'portrait',
      })
    } else {
      setOpts({
        includePhotos: false,
        includePassport: true,
        includePhone: true,
        includeAgency: true,
        includeDossierStatus: true,
        includeReference: false,
        includeBirthDate: false,
        includeHotels: false,
        includeFinance: canViewAmounts,
        includePaymentStatus: canViewAmounts,
        orientation: 'landscape',
      })
    }
  }

  const handleConfirm = (deliveryMode: 'save' | 'share' | 'print' = 'save') => {
    hapticImpact('light')
    const clean: PelerinPdfOptions = {
      ...opts,
      includeFinance: canViewAmounts ? opts.includeFinance : false,
      includePaymentStatus: canViewAmounts && opts.includeFinance ? opts.includePaymentStatus : false,
    }
    savePdfOptions(clean)
    onConfirm({ ...clean, deliveryMode })
  }

  const optionItems: Array<{
    key: keyof PelerinPdfOptions
    label: string
    sub: string
    icon: typeof FileText
    accent?: string
    hidden?: boolean
    disabled?: boolean
  }> = [
    {
      key: 'includePhotos',
      label: 'Photos en miniature',
      sub: 'Portrait 480×640 de chaque pèlerin',
      icon: Camera,
      accent: 'text-emerald-600',
    },
    {
      key: 'includePassport',
      label: 'Numéro de passeport',
      sub: 'N° passeport & date d’expiration',
      icon: CreditCard,
      accent: 'text-blue-600',
    },
    {
      key: 'includePhone',
      label: 'Numéro de téléphone',
      sub: 'Contact sous le nom du pèlerin',
      icon: Phone,
    },
    {
      key: 'includeBirthDate',
      label: 'Date de naissance & Sexe',
      sub: 'Identité complète pour listes officielles',
      icon: Calendar,
    },
    {
      key: 'includeAgency',
      label: 'Agence / Associé',
      sub: 'Nom de l’agence ou du partenaire',
      icon: Building2,
    },
    {
      key: 'includeDossierStatus',
      label: 'Suivi Dossier, Gouv & Nusuk',
      sub: 'Coches de conformité administrative',
      icon: ShieldCheck,
    },
    {
      key: 'includeReference',
      label: 'Référence dossier',
      sub: 'Code ou référence interne',
      icon: Hash,
    },
    {
      key: 'includeHotels',
      label: 'Hôtels (Mecque & Médine)',
      sub: 'Affectation hôtelière du pèlerin',
      icon: Hotel,
    },
    {
      key: 'includeFinance',
      label: 'Données financières',
      sub: 'Forfait, payé, solde & total encaissé',
      icon: Wallet,
      accent: 'text-amber-600',
      hidden: !canViewAmounts,
    },
    {
      key: 'includePaymentStatus',
      label: 'Statut de paiement',
      sub: opts.includeFinance
        ? 'Badge Soldé / Partiel / Impayé'
        : 'Masqué automatiquement sans données financières',
      icon: FileCheck2,
      accent: 'text-amber-600',
      hidden: !canViewAmounts || !opts.includeFinance,
    },
  ]

  const modalContent = (
    <div className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        ref={backdropRef}
        onClick={closeWithAnimation}
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150"
      />
      <div
        ref={sheetRef}
        {...swipeHandlers}
        style={{ willChange: 'transform' }}
        className="relative z-10 bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in slide-in-from-bottom duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div data-sheet-handle="true" className="sm:hidden bg-blue-600">
          <NativeSheetGrabber grabberRef={grabberRef} className="!pt-2 !pb-1" />
        </div>
        {/* En-tête */}
        <div data-sheet-handle="true" className="bg-gradient-to-r from-blue-900 to-blue-600 px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <FileText size={19} className="text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black leading-tight truncate">
                Personnaliser la liste PDF
              </h3>
              <p className="text-[11px] text-blue-100 font-semibold truncate mt-0.5">
                {count} pèlerin(s) • {title}
                {campagneLabel ? ` • ${campagneLabel}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Contenu scrollable */}
        <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4">
          {/* Modèles rapides 1-clic */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              Modèles rapides
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyPreset('officielle')}
                className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/60 text-[11px] font-extrabold text-slate-700 transition cursor-pointer"
              >
                Sans finance
              </button>
              <button
                type="button"
                onClick={() => applyPreset('photos')}
                className="px-2.5 py-2 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100/70 text-[11px] font-extrabold text-emerald-800 transition cursor-pointer"
              >
                Avec photos
              </button>
              {canViewAmounts ? (
                <button
                  type="button"
                  onClick={() => applyPreset('financiere')}
                  className="px-2.5 py-2 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 text-[11px] font-extrabold text-amber-900 transition cursor-pointer"
                >
                  Financier complet
                </button>
              ) : (
                <div className="px-2.5 py-2 rounded-xl border border-slate-100 bg-slate-50 text-[10px] font-bold text-slate-400 flex items-center justify-center">
                  Finance masquée
                </div>
              )}
            </div>
          </div>

          {/* Choix détaillé des colonnes */}
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
              Éléments à inclure sur la liste
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {optionItems
                .filter((it) => !it.hidden)
                .map((item) => {
                  const Icon = item.icon
                  const checked = Boolean(opts[item.key])
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggle(item.key)}
                      className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border text-left transition cursor-pointer ${
                        checked
                          ? 'border-blue-600 bg-blue-50/70 shadow-2xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <Icon
                          size={15}
                          className={`mt-0.5 shrink-0 ${
                            checked ? item.accent || 'text-blue-600' : 'text-slate-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 leading-tight">
                            {item.label}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                            {item.sub}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                          checked
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check size={12} strokeWidth={3} />}
                      </span>
                    </button>
                  )
                })}
            </div>

            {canViewAmounts && !opts.includeFinance && (
              <p className="mt-2.5 text-[11px] font-semibold text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
                Données financières désactivées : ni les montants ni le statut de paiement ne seront affichés sur le PDF.
              </p>
            )}
          </div>

          {/* Orientation */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] font-extrabold text-slate-600">Mise en page A4</span>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'portrait', label: 'Portrait' },
                  { id: 'landscape', label: 'Paysage' },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setOpts((prev) => ({ ...prev, orientation: o.id }))}
                  className={`px-3 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    opts.orientation === o.id
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {nomAgence && (
            <p className="text-[10px] text-slate-400 font-semibold">
              En-tête officielle : logo + <strong className="text-slate-600">{nomAgence}</strong> en grande police.
            </p>
          )}
        </div>

        {/* Actions : Enregistrer direct (téléphone/PC) · Partager · Imprimer */}
        <div className="px-4 sm:px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-3.5 border-t border-slate-100 bg-slate-50/70 space-y-2 shrink-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleConfirm('save')}
              className="h-11 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Download size={15} />
              <span>Enregistrer PDF</span>
            </button>
            <button
              type="button"
              onClick={() => handleConfirm('share')}
              className="h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Share2 size={15} />
              <span>Partager</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                hapticTap()
                closeWithAnimation()
              }}
              className="h-10 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-extrabold hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <X size={14} />
              <span>Fermer</span>
            </button>
            <button
              type="button"
              onClick={() => handleConfirm('print')}
              className="h-10 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-extrabold hover:bg-slate-100 flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Printer size={14} />
              <span>Imprimer</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
