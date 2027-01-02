'use client'

import { useState } from 'react'
import Link from 'next/link'
import { EyeOff, KeyRound, ArrowLeft } from 'lucide-react'
import { useHajjAmountPrivacy } from '@/lib/hajjAmountPrivacy'
import AmountPrivacyPinModal from '@/components/hajj/AmountPrivacyPinModal'
import { hapticTap } from '@/lib/nativeHaptics'

interface ClientModeFinancialShieldProps {
  pageTitle: string
  children: React.ReactNode
}

/**
 * Voile bancaire instantané « Mode Client à côté » (#18) pour les pages 100 % financières
 * (Comptabilité, État général, Virements, Comparateur).
 * Dès que les montants sont masqués, aucune marge, dépense ni recette ne peut fuiter à l'écran.
 */
export default function ClientModeFinancialShield({
  pageTitle,
  children,
}: ClientModeFinancialShieldProps) {
  const { amountsVisible, revealAmounts } = useHajjAmountPrivacy()
  const [pinOpen, setPinOpen] = useState(false)

  if (amountsVisible) {
    return <>{children}</>
  }

  return (
    <div className="min-h-[82dvh] flex flex-col items-center justify-center px-6 py-12 text-center bg-[#F8F9FB] dark:bg-[#0E1014]">
      <div className="w-full max-w-sm space-y-6">
        <div className="mx-auto w-14 h-14 rounded-full bg-slate-100 dark:bg-[#161920] border border-slate-200/80 dark:border-[#242935] flex items-center justify-center text-slate-700 dark:text-[#CBD5E1]">
          <EyeOff size={24} strokeWidth={1.6} />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-[#737D8F]">
            Mode client à côté actif
          </p>
          <h1 className="text-xl font-bold text-slate-900 dark:text-[#F1F5F9] tracking-tight">
            {pageTitle} protégée
          </h1>
          <p className="text-xs text-slate-500 dark:text-[#9AA3B2] leading-relaxed">
            Les montants, marges, bénéfices et dépenses sont masqués pour protéger vos données
            financières lorsqu’un client ou un partenaire est à côté de vous.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              hapticTap()
              setPinOpen(true)
            }}
            className="w-full h-11 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
          >
            <KeyRound size={15} strokeWidth={1.7} />
            <span>Déverrouiller avec mon PIN</span>
          </button>

          <Link
            href="/hajj/liste-pelerins"
            className="w-full h-10 rounded-2xl bg-white dark:bg-[#161920] border border-slate-200 dark:border-[#242935] text-slate-600 dark:text-[#CBD5E1] text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition"
          >
            <ArrowLeft size={14} strokeWidth={1.7} />
            <span>Revenir aux dossiers pèlerins</span>
          </Link>
        </div>
      </div>

      <AmountPrivacyPinModal
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onVerified={() => {
          revealAmounts()
          setPinOpen(false)
        }}
      />
    </div>
  )
}
