'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useHajjAmountPrivacy } from '@/lib/hajjAmountPrivacy'
import { useWorkProfile } from '@/lib/ProfileContext'
import AmountPrivacyPinModal from '@/components/hajj/AmountPrivacyPinModal'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'

interface ClientPrivacyToggleButtonProps {
  /** Style visuel selon le fond de l'en-tête */
  variant?: 'surface' | 'blue' | 'sidebar'
  compact?: boolean
  className?: string
}

/**
 * Bouton discret 1-tap « Mode Client à côté » (#18) :
 * - Montants visibles -> 1 tap masque INSTANTANÉMENT tous les montants, marges et dépenses
 *   sur toutes les pages de l'application (zéro PIN pour masquer).
 * - Montants masqués -> 1 tap ouvre le pavé PIN bancaire à 4 chiffres pour réafficher.
 */
export default function ClientPrivacyToggleButton({
  variant = 'surface',
  compact = false,
  className = '',
}: ClientPrivacyToggleButtonProps) {
  const { canViewAmounts } = useWorkProfile()
  const { amountsVisible, revealAmounts, hideAmounts } = useHajjAmountPrivacy()
  const [pinOpen, setPinOpen] = useState(false)

  if (!canViewAmounts) return null

  const handleClick = () => {
    if (amountsVisible) {
      hapticImpact('light')
      hideAmounts()
      nativeToast('Mode client activé : montants et marges masqués', 'info')
    } else {
      hapticTap()
      setPinOpen(true)
    }
  }

  const baseStyles =
    variant === 'blue'
      ? amountsVisible
        ? 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
        : 'bg-slate-900/40 hover:bg-slate-900/55 text-white border border-white/25'
      : variant === 'sidebar'
        ? amountsVisible
          ? 'bg-white/12 hover:bg-white/20 text-white border border-white/20 dark:bg-[#1E222B] dark:border-[#2A303E] dark:text-[#F1F5F9]'
          : 'bg-slate-900/25 hover:bg-slate-900/35 text-white border border-white/30 dark:bg-[#2563EB]/20 dark:border-[#2563EB]/40 dark:text-[#60A5FA]'
        : amountsVisible
          ? 'bg-white dark:bg-[#161920] border border-slate-200 dark:border-[#242935] text-slate-700 dark:text-[#CBD5E1] hover:bg-slate-50 dark:hover:bg-[#1E222B]'
          : 'bg-slate-900 dark:bg-[#2563EB] border border-slate-900 dark:border-[#2563EB] text-white'

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title={
          amountsVisible
            ? 'Mode client à côté : masquer immédiatement tous les montants (Ctrl+Shift+H)'
            : 'Déverrouiller les montants avec votre PIN'
        }
        aria-label={amountsVisible ? 'Activer le mode client (masquer montants)' : 'Afficher les montants'}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold text-xs transition active:scale-95 cursor-pointer shrink-0 ${
          compact ? 'h-9 px-2.5' : 'h-9 px-3'
        } ${baseStyles} ${className}`}
      >
        {amountsVisible ? (
          <EyeOff size={15} strokeWidth={1.7} />
        ) : (
          <Eye size={15} strokeWidth={1.7} />
        )}
        {!compact && (
          <span className="whitespace-nowrap">
            {amountsVisible ? 'Mode client' : 'Montants masqués'}
          </span>
        )}
      </button>

      <AmountPrivacyPinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onVerified={() => {
          revealAmounts()
          setPinOpen(false)
        }}
      />
    </>
  )
}
