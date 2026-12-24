'use client'

import React from 'react'
import {
  KaabaDashboardIcon,
  PilgrimsGroupIcon,
  PassportAddIcon,
  MedinaHotelIcon,
  VisaPassportOpenIcon,
  TreasuryLedgerIcon,
  FlightTransferIcon,
} from '@/components/icons/HajjNavIcons'

export type ArchitecturalEmptyKind =
  | 'search'
  | 'pilgrims'
  | 'finance'
  | 'transfers'
  | 'documents'
  | 'hotels'
  | 'general'

interface ArchitecturalEmptyStateProps {
  kind?: ArchitecturalEmptyKind
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  compact?: boolean
}

function EmptyIllustration({ kind }: { kind: ArchitecturalEmptyKind }) {
  const props = { size: 42, strokeWidth: 1.35, className: 'text-slate-400 dark:text-[#60A5FA]/80' }
  switch (kind) {
    case 'pilgrims':
      return <PilgrimsGroupIcon {...props} />
    case 'finance':
      return <TreasuryLedgerIcon {...props} />
    case 'transfers':
      return <FlightTransferIcon {...props} />
    case 'documents':
      return <VisaPassportOpenIcon {...props} />
    case 'hotels':
      return <MedinaHotelIcon {...props} />
    case 'search':
      return <PassportAddIcon {...props} />
    default:
      return <KaabaDashboardIcon {...props} />
  }
}

/**
 * État vide architectural sur mesure (trait fin 1.35px assorti aux icônes Hajj).
 * 100 % monochrome en clair et en sombre, zéro clipart générique.
 */
export function ArchitecturalEmptyState({
  kind = 'general',
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}: ArchitecturalEmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center px-5 ${
        compact ? 'py-8' : 'py-12'
      }`}
    >
      <div className="w-16 h-16 rounded-2xl bg-slate-100/80 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#252A36] flex items-center justify-center mb-3.5">
        <EmptyIllustration kind={kind} />
      </div>
      <p className="text-sm font-black text-slate-800 dark:text-[#F1F5F9] tracking-tight">
        {title}
      </p>
      {description && (
        <p className="text-xs font-medium text-slate-500 dark:text-[#8C96A8] mt-1 max-w-xs leading-relaxed">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 h-10 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold tracking-tight inline-flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  )
}
