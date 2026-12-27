'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Delete, Loader2, X } from 'lucide-react'
import { useWorkProfile } from '@/lib/ProfileContext'
import { hapticError, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'

interface AmountPrivacyPinModalProps {
  open: boolean
  onClose: () => void
  onVerified: () => void
}

const PIN_LENGTH = 4
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

/**
 * Tiroir de déverrouillage bancaire minimaliste (strictement 4 chiffres) :
 * - Zéro boîte d'icône superflue, zéro bouton « Valider » redondant
 * - Validation instantanée dès le 4e chiffre saisi (clavier PC ou pavé tactile aéré)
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
  const [shakeTick, setShakeTick] = useState(0)
  const verifyingRef = useRef(false)

  useLockBodyScroll(open)
  useRegisterBackOverlay(open, onClose)

  useEffect(() => {
    if (!open) {
      setPin('')
      setError(null)
      setVerifying(false)
      verifyingRef.current = false
    }
  }, [open])

  const activeCandidate =
    profiles.find((p) => p.id === profile?.id) || profile

  const runVerification = useCallback(
    async (candidatePin: string) => {
      if (verifyingRef.current) return
      if (!activeCandidate) {
        setError('Profil actif introuvable.')
        setPin('')
        return
      }

      verifyingRef.current = true
      setVerifying(true)
      setError(null)
      try {
        await verifyProfilePin(activeCandidate, candidatePin)
        hapticSuccess()
        setPin('')
        onVerified()
      } catch (err: any) {
        hapticError()
        setError(err?.message || 'Code PIN incorrect')
        setShakeTick((t) => t + 1)
        window.setTimeout(() => {
          setPin('')
        }, 220)
      } finally {
        verifyingRef.current = false
        setVerifying(false)
      }
    },
    [activeCandidate, onVerified, verifyProfilePin]
  )

  const appendDigit = useCallback(
    (digit: string) => {
      if (verifyingRef.current) return
      hapticTap()
      setError(null)
      setPin((prev) => {
        if (prev.length >= PIN_LENGTH) return prev
        const next = prev + digit
        if (next.length === PIN_LENGTH) {
          window.setTimeout(() => {
            void runVerification(next)
          }, 90)
        }
        return next
      })
    },
    [runVerification]
  )

  const removeDigit = useCallback(() => {
    if (verifyingRef.current) return
    hapticTap()
    setError(null)
    setPin((prev) => prev.slice(0, -1))
  }, [])

  // Support clavier physique PC (0-9, Retour arrière, Échap)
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
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        appendDigit(e.key)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, appendDigit, removeDigit, onClose])

  if (!open) return null

  return (
    <div
      onClick={() => {
        if (!verifying) {
          hapticTap()
          onClose()
        }
      }}
      className="fixed inset-0 z-[10050] bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-[380px] bg-white dark:bg-[#11141B] rounded-t-[2.5rem] sm:rounded-[2.25rem] border-t sm:border border-slate-200/80 dark:border-[#222733] shadow-2xl px-8 pt-4 pb-[max(2.25rem,env(safe-area-inset-bottom))] animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
      >
        {/* Poignée sobre mobile */}
        <div className="sm:hidden w-10 h-1 rounded-full bg-slate-200 dark:bg-[#2A303E] mx-auto mb-5" />

        {/* Bouton fermer discret */}
        <button
          type="button"
          onClick={() => {
            hapticTap()
            onClose()
          }}
          aria-label="Fermer"
          className="absolute top-5 right-5 w-9 h-9 rounded-full text-slate-400 hover:text-slate-700 dark:text-[#737D8F] dark:hover:text-[#F1F5F9] hover:bg-slate-100/80 dark:hover:bg-[#1E222B] flex items-center justify-center transition-colors cursor-pointer"
        >
          <X size={18} strokeWidth={1.75} />
        </button>

        {/* En-tête typographique épuré et aéré */}
        <div className="text-center pt-3 pb-2">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.22em] text-blue-600 dark:text-[#60A5FA]">
            Code PIN requis
          </p>
          <h3 className="text-xl font-black text-slate-900 dark:text-[#F8FAFC] tracking-tight mt-2">
            Afficher les montants
          </h3>
          <p className="text-xs font-medium text-slate-400 dark:text-[#737D8F] mt-1.5">
            {activeCandidate?.name || 'Profil actif'}
          </p>
        </div>

        {/* 4 emplacements PIN strictement (jamais 6), très espacés */}
        <div
          key={shakeTick}
          className="flex items-center justify-center gap-6 py-8 min-h-[84px]"
        >
          {verifying ? (
            <Loader2 size={22} className="animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
          ) : (
            Array.from({ length: PIN_LENGTH }).map((_, idx) => {
              const filled = idx < pin.length
              return (
                <div
                  key={idx}
                  className="flex flex-col items-center gap-2.5 w-7"
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                      filled
                        ? 'bg-[#2563EB] dark:bg-[#60A5FA] scale-115'
                        : 'bg-transparent border-[1.75px] border-slate-300 dark:border-[#3A4256]'
                    }`}
                  />
                  <span
                    className={`w-full h-[1.5px] rounded-full transition-colors duration-150 ${
                      error
                        ? 'bg-rose-400'
                        : filled
                          ? 'bg-[#2563EB] dark:bg-[#60A5FA]'
                          : 'bg-slate-200 dark:bg-[#242935]'
                    }`}
                  />
                </div>
              )
            })
          )}
        </div>

        {/* Zone erreur dédiée sans saut de mise en page */}
        <div className="min-h-[22px] mb-5 text-center">
          {error && (
            <p className="text-xs font-semibold text-rose-600 dark:text-[#B4BDCE]">
              {error}
            </p>
          )}
        </div>

        {/* Pavé numérique circulaire très aéré, sans boîtes grises */}
        <div className="grid grid-cols-3 gap-x-7 gap-y-4 max-w-[272px] mx-auto select-none">
          {KEYS.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={verifying}
              onClick={() => appendDigit(digit)}
              className="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-[25px] font-semibold tabular-nums text-slate-900 dark:text-[#F8FAFC] hover:bg-slate-100/80 dark:hover:bg-[#1B1F2A] active:bg-slate-200/80 dark:active:bg-[#252B39] active:scale-92 transition-all duration-150 cursor-pointer disabled:opacity-40"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            disabled={verifying}
            onClick={() => {
              hapticTap()
              onClose()
            }}
            className="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-[11.5px] font-semibold text-slate-400 dark:text-[#737D8F] hover:text-slate-700 dark:hover:text-[#F1F5F9] active:scale-92 transition-all cursor-pointer"
          >
            Annuler
          </button>

          <button
            type="button"
            disabled={verifying}
            onClick={() => appendDigit('0')}
            className="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-[25px] font-semibold tabular-nums text-slate-900 dark:text-[#F8FAFC] hover:bg-slate-100/80 dark:hover:bg-[#1B1F2A] active:bg-slate-200/80 dark:active:bg-[#252B39] active:scale-92 transition-all duration-150 cursor-pointer disabled:opacity-40"
          >
            0
          </button>

          <button
            type="button"
            disabled={verifying || pin.length === 0}
            onClick={removeDigit}
            aria-label="Effacer le dernier chiffre"
            className="w-16 h-16 mx-auto rounded-full flex items-center justify-center text-slate-500 dark:text-[#9AA3B2] hover:bg-slate-100/70 dark:hover:bg-[#1B1F2A] active:scale-92 transition-all cursor-pointer disabled:opacity-25"
          >
            <Delete size={21} strokeWidth={1.65} />
          </button>
        </div>
      </div>
    </div>
  )
}
