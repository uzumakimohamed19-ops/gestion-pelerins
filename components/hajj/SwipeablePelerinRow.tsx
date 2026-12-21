'use client'

import React, { useRef, useState } from 'react'
import { MessageCircle, Phone, Wallet } from 'lucide-react'
import { hapticTap } from '@/lib/nativeHaptics'

interface SwipeablePelerinRowProps {
  disabled?: boolean
  hasPhone: boolean
  onCall?: () => void
  onWhatsApp?: () => void
  onQuickPay?: () => void
  children: React.ReactNode
}

const SNAP_THRESHOLD = 54

/**
 * Conteneur ultra-léger Swipe-to-Action (100 % GPU translate3d, zéro re-render pendant le glissement).
 * Révèle des boutons circulaires modernes et épurés (Appel · WhatsApp · Payer) sans rectangles lourds.
 */
export default function SwipeablePelerinRow({
  disabled = false,
  hasPhone,
  onCall,
  onWhatsApp,
  onQuickPay,
  children,
}: SwipeablePelerinRowProps) {
  const [open, setOpen] = useState(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const startRef = useRef<{ x: number; y: number; baseOffset: number } | null>(null)
  const lockedAxisRef = useRef<'x' | 'y' | null>(null)
  const currentXRef = useRef(0)

  const actionCount =
    (hasPhone && onCall ? 1 : 0) +
    (hasPhone && onWhatsApp ? 1 : 0) +
    (onQuickPay ? 1 : 0)
  const maxReveal = actionCount === 3 ? 168 : actionCount === 2 ? 116 : 64

  const setTransform = (x: number, animate = false) => {
    const el = contentRef.current
    if (!el) return
    el.style.transition = animate ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none'
    el.style.transform = `translate3d(${x}px, 0, 0)`
    currentXRef.current = x
  }

  const closeRow = () => {
    setOpen(false)
    setTransform(0, true)
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (disabled || actionCount === 0 || e.touches.length !== 1) return
    const t = e.touches[0]
    startRef.current = { x: t.clientX, y: t.clientY, baseOffset: currentXRef.current }
    lockedAxisRef.current = null
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (disabled || !startRef.current || e.touches.length !== 1) return
    const t = e.touches[0]
    const dx = t.clientX - startRef.current.x
    const dy = t.clientY - startRef.current.y

    if (!lockedAxisRef.current) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
      lockedAxisRef.current = Math.abs(dx) > Math.abs(dy) * 1.35 ? 'x' : 'y'
    }

    if (lockedAxisRef.current !== 'x') return

    const next = Math.max(-maxReveal, Math.min(0, startRef.current.baseOffset + dx))
    setTransform(next, false)
  }

  const handleTouchEnd = () => {
    if (!startRef.current) return
    const wasHorizontal = lockedAxisRef.current === 'x'
    startRef.current = null
    lockedAxisRef.current = null

    if (!wasHorizontal) return

    if (currentXRef.current <= -SNAP_THRESHOLD) {
      hapticTap()
      setOpen(true)
      setTransform(-maxReveal, true)
    } else {
      setOpen(false)
      setTransform(0, true)
    }
  }

  return (
    <div className="relative overflow-hidden rounded-2xl cv-card">
      {/* Actions circulaires modernes révélées au glissement */}
      <div
        aria-hidden={!open}
        className="absolute inset-y-0 right-0 flex items-center justify-end gap-2.5 pr-2.5 pl-3"
      >
        {hasPhone && onCall && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              hapticTap()
              closeRow()
              onCall()
            }}
            className="flex flex-col items-center justify-center gap-1 active:scale-90 transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-blue-600 text-white shadow-sm flex items-center justify-center">
              <Phone size={16} />
            </span>
            <span className="text-[9.5px] font-bold text-slate-600 leading-none">Appel</span>
          </button>
        )}
        {hasPhone && onWhatsApp && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              hapticTap()
              closeRow()
              onWhatsApp()
            }}
            className="flex flex-col items-center justify-center gap-1 active:scale-90 transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-emerald-600 text-white shadow-sm flex items-center justify-center">
              <MessageCircle size={16} />
            </span>
            <span className="text-[9.5px] font-bold text-slate-600 leading-none">WhatsApp</span>
          </button>
        )}
        {onQuickPay && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              hapticTap()
              closeRow()
              onQuickPay()
            }}
            className="flex flex-col items-center justify-center gap-1 active:scale-90 transition cursor-pointer"
          >
            <span className="w-10 h-10 rounded-full bg-slate-900 text-white shadow-sm flex items-center justify-center">
              <Wallet size={16} />
            </span>
            <span className="text-[9.5px] font-bold text-slate-600 leading-none">Payer</span>
          </button>
        )}
      </div>

      {/* Carte glissante au premier plan */}
      <div
        ref={contentRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClickCapture={(e) => {
          if (open) {
            e.stopPropagation()
            closeRow()
          }
        }}
        className="relative z-10 will-change-transform"
      >
        {children}
      </div>
    </div>
  )
}
