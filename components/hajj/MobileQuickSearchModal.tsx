/* eslint-disable @next/next/no-img-element */
'use client'

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { ChevronRight, Clock, MessageCircle, Phone, Search, X } from 'lucide-react'
import { getPassportPublicUrl } from '@/lib/hajjPassport'
import { formatHajjMoney, type HajjCurrency } from '@/lib/hajjCurrency'
import { hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { getRecentPilgrims, type RecentPilgrimEntry } from '@/lib/recentPilgrims'
import {
  NativeSheetCloseFooter,
  NativeSheetGrabber,
  useNativeSheetSwipe,
} from '@/components/ui/NativeBottomSheet'
import { ArchitecturalEmptyState } from '@/components/ui/ArchitecturalEmptyState'
import VoiceMicButton from '@/components/VoiceMicButton'

export interface QuickSearchPelerin {
  id?: string | number
  prenom?: string
  nom_complet?: string
  num_passeport?: string | null
  telephone_pelerin?: string
  photo_url?: string | null
  prix_package?: number
  total_paye?: number
  devise: HajjCurrency
}

interface MobileQuickSearchModalProps {
  open: boolean
  onClose: () => void
  pelerins: QuickSearchPelerin[]
  canViewAmounts: boolean
}

export default function MobileQuickSearchModal({
  open,
  onClose,
  pelerins,
  canViewAmounts,
}: MobileQuickSearchModalProps) {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [query, setQuery] = useState('')
  const [recentList, setRecentList] = useState<RecentPilgrimEntry[]>([])
  const deferredQuery = useDeferredValue(query)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (open) {
      setQuery('')
      setRecentList(getRecentPilgrims())
      const t = window.setTimeout(() => inputRef.current?.focus(), 100)
      return () => window.clearTimeout(t)
    }
  }, [open])

  useRegisterBackOverlay(open, onClose)
  useLockBodyScroll(open)

  const { sheetRef, backdropRef, grabberRef, closeWithAnimation, swipeHandlers } =
    useNativeSheetSwipe({ open, onClose })

  const results = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase()
    if (!q) return pelerins.slice(0, 8)
    return pelerins
      .filter((p) => {
        const hay = `${p.prenom || ''} ${p.nom_complet || ''} ${p.num_passeport || ''} ${p.telephone_pelerin || ''}`.toLowerCase()
        return hay.includes(q)
      })
      .slice(0, 25)
  }, [pelerins, deferredQuery])

  if (!mounted || !open) return null

  return createPortal(
    <div className="fixed inset-0 z-[99998] flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div
        ref={backdropRef}
        onClick={closeWithAnimation}
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
      />
      <div
        ref={sheetRef}
        {...swipeHandlers}
        onClick={(e) => e.stopPropagation()}
        style={{ willChange: 'transform' }}
        className="relative z-10 w-full sm:max-w-lg bg-white dark:bg-[#161920] rounded-t-[2rem] sm:rounded-3xl shadow-2xl dark:shadow-none border-t sm:border border-slate-200 dark:border-[#242935] overflow-hidden flex flex-col max-h-[88dvh] animate-in slide-in-from-bottom duration-200"
      >
        <NativeSheetGrabber grabberRef={grabberRef} className="sm:hidden" />

        {/* Barre de recherche Spotlight */}
        <div className="px-4 pt-1 pb-3 border-b border-slate-100 dark:border-[#222733] flex items-center gap-2 shrink-0">
          <div className="relative flex-1">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-600 pointer-events-none"
            />
            <input
              ref={inputRef}
              type="search"
              enterKeyHint="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom, passeport, téléphone…"
              className="w-full h-11 pl-10 pr-16 rounded-2xl bg-slate-100 text-slate-900 text-sm font-bold placeholder:text-slate-400 outline-none focus:bg-slate-50 focus:ring-2 focus:ring-blue-500/30 transition"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Effacer"
                  className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
              <VoiceMicButton
                onTranscript={(text) => setQuery(text)}
                className="w-7 h-7 rounded-full"
                size={13}
              />
            </div>
          </div>
        </div>

        {/* Résultats instantanés + Consultés récemment */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2.5 space-y-2">
          {!query.trim() && recentList.length > 0 && (
            <div className="pb-1">
              <p className="px-1.5 pb-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Clock size={11} />
                <span>Consultés récemment</span>
              </p>
              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                {recentList.map((r) => {
                  const href = `/hajj/pelerin?id=${r.id}`
                  const photoUrl = r.photo_url ? getPassportPublicUrl(r.photo_url) : null
                  const initials = `${(r.prenom || '?')[0] || ''}${(r.nom_complet || '')[0] || ''}`.toUpperCase()
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onTouchStart={() => router.prefetch(href)}
                      onClick={() => {
                        hapticTap()
                        onClose()
                        router.push(href)
                      }}
                      className="shrink-0 flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full bg-slate-50 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#2A303E] active:scale-95 transition cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-600 font-black text-[10px] flex items-center justify-center overflow-hidden shrink-0">
                        {photoUrl ? (
                          <img src={photoUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          initials
                        )}
                      </span>
                      <span className="text-[11px] font-bold text-slate-800 dark:text-[#E2E8F0] max-w-[115px] truncate">
                        {r.prenom} {r.nom_complet}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {results.length === 0 ? (
            <ArchitecturalEmptyState
              kind="search"
              compact
              title={`Aucun résultat pour « ${query} »`}
              description="Vérifiez l’orthographe, le numéro de passeport ou enregistrez directement ce nouveau pèlerin."
              actionLabel="Ajouter un pèlerin"
              onAction={() => {
                hapticTap()
                onClose()
                router.push('/hajj/ajouter-pelerin')
              }}
            />
          ) : (
            <div className="space-y-1.5">
              {!query.trim() && (
                <p className="px-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Dossiers de la campagne
                </p>
              )}
              {results.map((p) => {
                const href = `/hajj/pelerin?id=${p.id}`
                const photoUrl = p.photo_url ? getPassportPublicUrl(p.photo_url) : null
                const initials = `${(p.prenom || '?')[0] || ''}${(p.nom_complet || '')[0] || ''}`.toUpperCase()
                const reste = Math.max(0, (p.prix_package || 0) - (p.total_paye || 0))
                return (
                  <div
                    key={String(p.id)}
                    onTouchStart={() => router.prefetch(href)}
                    onClick={() => {
                      hapticTap()
                      onClose()
                      router.push(href)
                    }}
                    className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50/70 active:bg-blue-50 border border-slate-100 cursor-pointer transition"
                  >
                    <div className="w-10 h-10 rounded-xl bg-blue-100/70 text-blue-700 font-black text-xs flex items-center justify-center overflow-hidden shrink-0">
                      {photoUrl ? (
                        <img src={photoUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span>{initials}</span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-slate-900 truncate">
                        {p.prenom} {p.nom_complet}
                      </p>
                      <p className="text-[11px] text-slate-500 font-semibold truncate">
                        <span className="font-mono">{p.num_passeport || 'Sans passeport'}</span>
                        {canViewAmounts && reste > 0 ? (
                          <span className="ap-amount">
                            {` • Reste ${formatHajjMoney(reste, p.devise, { compact: true })}`}
                          </span>
                        ) : null}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {p.telephone_pelerin && (
                        <>
                          <a
                            href={`tel:${p.telephone_pelerin.replace(/[^\d+]/g, '')}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              hapticTap()
                            }}
                            aria-label="Appeler"
                            className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center"
                          >
                            <Phone size={14} />
                          </a>
                          <a
                            href={`https://wa.me/${p.telephone_pelerin.replace(/\D/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => {
                              e.stopPropagation()
                              hapticTap()
                            }}
                            aria-label="WhatsApp"
                            className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center"
                          >
                            <MessageCircle size={14} />
                          </a>
                        </>
                      )}
                      <ChevronRight size={15} className="text-slate-400" />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <NativeSheetCloseFooter onClose={closeWithAnimation} />
      </div>
    </div>,
    document.body
  )
}
