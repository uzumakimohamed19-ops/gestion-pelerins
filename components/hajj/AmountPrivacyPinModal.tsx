'use client'

import { useCallback, useEffect, useState } from 'react'
import { Delete, Eye, Loader2, Lock, X } from 'lucide-react'
import { useWorkProfile } from '@/lib/ProfileContext'
import { hapticError, hapticImpact, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'

interface AmountPrivacyPinModalProps {
  open: boolean
  onClose: () => void
  onVerified: () => void
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

/**
 * Modale bancaire de vérification PIN avant d'afficher les montants financiers
 * (Tableau de bord & Montants globaux Liste des pèlerins).
 * Clavier physique PC (0-9, Retour, Entrée, Échap) + pavé tactile 60 FPS mobile.
 */
export default function AmountPrivacyPinModal({
  open,
  onClose,
  onVerified,
}: AmountPrivacyPinModalProps) {
  const { profile, profiles, verifyProfilePin } = useWorkProfile()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)

  useLockBodyScroll(open)
  useRegisterBackOverlay(open, onClose)

  useEffect(() => {
    if (!open) {
      setPin('')
      setError(null)
      setVerifying(false)
    }
  }, [open])

  const activeCandidate =
    profiles.find((p) => p.id === profile?.id) || profile

  const handleSubmit = useCallback(async () => {
    if (verifying) return
    if (!activeCandidate) {
      setError('Profil actif introuvable.')
      return
    }
    if (pin.length < 4) {
      hapticError()
      setError('Entrez votre code PIN (4 à 6 chiffres).')
      return
    }

    setVerifying(true)
    setError(null)
    try {
      await verifyProfilePin(activeCandidate, pin)
      hapticSuccess()
      setPin('')
      onVerified()
    } catch (err: any) {
      hapticError()
      setError(err?.message || 'Code PIN incorrect.')
      setPin('')
    } finally {
      setVerifying(false)
    }
  }, [activeCandidate, onVerified, pin, verifyProfilePin, verifying])

  const appendDigit = useCallback((digit: string) => {
    if (verifying) return
    hapticTap()
    setError(null)
    setPin((prev) => (prev.length >= 6 ? prev : prev + digit))
  }, [verifying])

  const removeDigit = useCallback(() => {
    if (verifying) return
    hapticTap()
    setError(null)
    setPin((prev) => prev.slice(0, -1))
  }, [verifying])

  // Support complet clavier physique PC
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'Backspace') {
        e.preventDefault()
        removeDigit()
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        void handleSubmit()
        return
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        appendDigit(e.key)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, appendDigit, removeDigit, handleSubmit, onClose])

  if (!open) return null

  return (
    <div
      onClick={() => {
        if (!verifying) {
          hapticTap()
          onClose()
        }
      }}
      className="fixed inset-0 z-[10050] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[360px] bg-white dark:bg-[#161920] rounded-t-[2rem] sm:rounded-3xl border border-slate-200 dark:border-[#242935] shadow-2xl px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
      >
        {/* Barre supérieure */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-[#2563EB]/15 text-blue-600 dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Lock size={17} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-slate-900 dark:text-[#F1F5F9] leading-tight">
                Afficher les montants
              </h3>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-[#737D8F] truncate">
                Code PIN de {activeCandidate?.name || 'votre profil'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticTap()
              onClose()
            }}
            aria-label="Fermer"
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#1E222B] text-slate-500 dark:text-[#9AA3B2] flex items-center justify-center hover:bg-slate-200/70 cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        </div>

        {/* Pastilles PIN (4 à 6 chiffres) */}
        <div className="flex items-center justify-center gap-3 py-3">
          {Array.from({ length: 6 }).map((_, idx) => {
            const filled = idx < pin.length
            const requiredSlot = idx < 4
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                  filled
                    ? 'bg-[#2563EB] dark:bg-[#60A5FA] scale-110'
                    : requiredSlot
                      ? 'bg-slate-200 dark:bg-[#2A303E]'
                      : 'bg-slate-100 dark:bg-[#1E222B] border border-slate-200/80 dark:border-[#2A303E]'
                }`}
              />
            )
          })}
        </div>

        {/* Message d'erreur */}
        <div className="min-h-[20px] mb-3 text-center">
          {error ? (
            <p className="text-[11.5px] font-bold text-rose-600 dark:text-[#B4BDCE] leading-snug">
              {error}
            </p>
          ) : (
            <p className="text-[11px] font-medium text-slate-400 dark:text-[#737D8F]">
              Saisissez votre PIN (4 à 6 chiffres) puis validez
            </p>
          )}
        </div>

        {/* Pavé numérique bancaire */}
        <div className="grid grid-cols-3 gap-2.5 mb-4 select-none">
          {KEYS.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={verifying}
              onClick={() => appendDigit(digit)}
              className="h-12 rounded-2xl bg-slate-100/90 dark:bg-[#1E222B] hover:bg-slate-200/80 dark:hover:bg-[#252A36] active:scale-95 text-lg font-black text-slate-900 dark:text-[#F1F5F9] transition-all cursor-pointer disabled:opacity-50"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            disabled={verifying || pin.length === 0}
            onClick={() => {
              hapticTap()
              setPin('')
              setError(null)
            }}
            className="h-12 rounded-2xl bg-slate-50 dark:bg-[#12151C] text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#737D8F] active:scale-95 transition-all cursor-pointer disabled:opacity-40"
          >
            Effacer
          </button>

          <button
            type="button"
            disabled={verifying}
            onClick={() => appendDigit('0')}
            className="h-12 rounded-2xl bg-slate-100/90 dark:bg-[#1E222B] hover:bg-slate-200/80 dark:hover:bg-[#252A36] active:scale-95 text-lg font-black text-slate-900 dark:text-[#F1F5F9] transition-all cursor-pointer disabled:opacity-50"
          >
            0
          </button>

          <button
            type="button"
            disabled={verifying || pin.length === 0}
            onClick={removeDigit}
            aria-label="Supprimer un chiffre"
            className="h-12 rounded-2xl bg-slate-50 dark:bg-[#12151C] text-slate-600 dark:text-[#9AA3B2] flex items-center justify-center active:scale-95 transition-all cursor-pointer disabled:opacity-40"
          >
            <Delete size={19} />
          </button>
        </div>

        {/* Bouton Déverrouiller */}
        <button
          type="button"
          disabled={verifying || pin.length < 4}
          onClick={() => {
            hapticImpact('light')
            void handleSubmit()
          }}
          className="w-full h-11 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45"
        >
          {verifying ? (
            <>
              <Loader2 size={15} className="animate-spin" />
              <span>Vérification…</span>
            </>
          ) : (
            <>
              <Eye size={15} />
              <span>Déverrouiller les montants</span>
            </>
          )}
        </button>
      </div>
    </div>
  )
}
