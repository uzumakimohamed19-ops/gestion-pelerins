'use client'

import { useMemo, useState } from 'react'
import { Check, Copy, ExternalLink, Link2, MessageCircle, X } from 'lucide-react'
import {
  buildPilgrimTrackingUrl,
  buildPilgrimTrackingWhatsAppMessage,
  computePilgrimTrackingCode,
} from '@/lib/hajjTracking'
import { hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'

interface PilgrimTrackingShareModalProps {
  open: boolean
  onClose: () => void
  pelerinId: string
  pelerinName: string
  numPasseport?: string | null
  telephone?: string | null
  agenceName: string
}

/**
 * Modale de partage du Lien Privé de Suivi Pèlerin (#16) :
 * - Lien direct sans création de compte (`/suivi?id=...&code=...`)
 * - Code d'accès à 6 caractères + envoi WhatsApp en 1 tap + copie presse-papier
 */
export default function PilgrimTrackingShareModal({
  open,
  onClose,
  pelerinId,
  pelerinName,
  numPasseport,
  telephone,
  agenceName,
}: PilgrimTrackingShareModalProps) {
  const [copied, setCopied] = useState(false)

  const trackingCode = useMemo(
    () => computePilgrimTrackingCode(pelerinId, numPasseport),
    [pelerinId, numPasseport]
  )

  const trackingUrl = useMemo(
    () =>
      buildPilgrimTrackingUrl({
        pelerinId,
        numPasseport,
        origin: typeof window !== 'undefined' ? window.location.origin : undefined,
      }),
    [pelerinId, numPasseport]
  )

  const whatsappText = useMemo(
    () =>
      buildPilgrimTrackingWhatsAppMessage({
        pelerinName,
        agenceName,
        trackingUrl,
        trackingCode,
        numPasseport,
      }),
    [pelerinName, agenceName, trackingUrl, trackingCode, numPasseport]
  )

  if (!open) return null

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trackingUrl)
      setCopied(true)
      hapticSuccess()
      nativeToast('Lien privé copié', 'success')
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      nativeToast('Impossible de copier automatiquement', 'error')
    }
  }

  const handleWhatsApp = () => {
    hapticTap()
    const rawDigits = (telephone || '').replace(/\D/g, '')
    const waNumber = rawDigits.length === 8 ? `223${rawDigits}` : rawDigits
    const url = waNumber
      ? `https://wa.me/${waNumber}?text=${encodeURIComponent(whatsappText)}`
      : `https://wa.me/?text=${encodeURIComponent(whatsappText)}`
    window.open(url, '_blank', 'noopener')
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[10005] bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white dark:bg-[#161920] rounded-t-[2rem] sm:rounded-3xl border border-slate-200/80 dark:border-[#242935] shadow-2xl p-5 sm:p-6 space-y-5 animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link2 size={20} strokeWidth={1.65} className="text-blue-600 dark:text-[#60A5FA]" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-[#F1F5F9] tracking-tight">
                Lien privé de suivi pèlerin
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#9AA3B2]">
                Lecture seule sans compte pour {pelerinName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#1E222B] text-slate-500 flex items-center justify-center cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-[#9AA3B2] leading-relaxed">
          Le pèlerin ou sa famille peut suivre en direct l’avancement du dossier (passeport, visa,
          paiements, reste à payer, hôtel et vol) sans voir les autres dossiers ni vos marges.
        </p>

        {/* Code d'accès */}
        <div className="rounded-2xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#2A303E] p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-400">Code d’accès privé</p>
            <p className="text-xl font-bold tracking-[0.22em] text-slate-900 dark:text-[#F1F5F9] font-mono mt-0.5">
              {trackingCode}
            </p>
          </div>
          <a
            href={trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3 rounded-xl bg-white dark:bg-[#161920] border border-slate-200 dark:border-[#2A303E] text-xs font-semibold text-slate-700 dark:text-[#CBD5E1] inline-flex items-center gap-1.5 hover:bg-slate-100 transition"
          >
            <ExternalLink size={13} />
            <span>Aperçu</span>
          </a>
        </div>

        {/* Lien copiable */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={trackingUrl}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-xs text-slate-600 dark:text-[#CBD5E1] font-mono truncate outline-none"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="h-10 px-3.5 rounded-xl bg-slate-900 dark:bg-[#2563EB] text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copié' : 'Copier'}</span>
          </button>
        </div>

        {/* Envoi WhatsApp */}
        <button
          type="button"
          onClick={handleWhatsApp}
          className="w-full h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
        >
          <MessageCircle size={16} />
          <span>Envoyer sur WhatsApp au pèlerin</span>
        </button>
      </div>
    </div>
  )
}
