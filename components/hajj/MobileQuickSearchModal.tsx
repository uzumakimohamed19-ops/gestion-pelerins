/* eslint-disable @next/next/no-img-element */
'use client'

import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { ChevronRight, MessageCircle, Phone, Search, UserPlus, X } from 'lucide-react'
import { getPassportPublicUrl } from '@/lib/hajjPassport'
import { formatHajjMoney, type HajjCurrency } from '@/lib/hajjCurrency'
import { hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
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
  const deferredQuery = useDeferredValue(query)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (open) {
      setQuery('')
      const t = window.setTimeout(() => inputRef.current?.focus(), 80)
      return () => window.clearTimeout(t)
    }
  }, [open])

  useRegisterBackOverlay(open, onClose)
  useLockBodyScroll(open)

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
    <div
      className="fixed inset-0 z-[99998] bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-0 sm:p-6 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white rounded-b-[2rem] sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[86dvh]"
        style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
      >
        {/* Barre de recherche Spotlight */}
        <div className="px-4 pt-2 pb-3 border-b border-slate-100 flex items-center gap-2.5 shrink-0">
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
              placeholder="Rechercher un pèlerin (nom, passeport, tél)…"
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

          <button
            type="button"
            onClick={() => {
              hapticTap()
              onClose()
            }}
            className="h-11 px-3 rounded-2xl text-xs font-black text-slate-500 active:bg-slate-100 cursor-pointer shrink-0"
          >
            Fermer
          </button>
        </div>

        {/* Résultats instantanés */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2.5 space-y-1.5">
          {results.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <p className="text-sm font-black text-slate-700">
                Aucun pèlerin trouvé pour « {query} »
              </p>
              <button
                type="button"
                onClick={() => {
                  hapticTap()
                  onClose()
                  router.push('/hajj/ajouter-pelerin')
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-black shadow-sm active:scale-95 transition cursor-pointer"
              >
                <UserPlus size={15} />
                <span>Ajouter ce pèlerin</span>
              </button>
            </div>
          ) : (
            results.map((p) => {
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
                      {canViewAmounts && reste > 0
                        ? ` • Reste ${formatHajjMoney(reste, p.devise, { compact: true })}`
                        : ''}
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
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
