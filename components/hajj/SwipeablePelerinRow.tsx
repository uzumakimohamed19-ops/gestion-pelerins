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

const MAX_REVEAL = 148
const SNAP_THRESHOLD = 58

/**
 * Conteneur ultra-léger Swipe-to-Action (100 % GPU translate3d, zéro re-render pendant le glissement).
 * Glisser vers la gauche révèle Appeler · WhatsApp · Encaisser sans perturber le scroll vertical.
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
    if (disabled || e.touches.length !== 1) return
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

    const next = Math.max(-MAX_REVEAL, Math.min(0, startRef.current.baseOffset + dx))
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
      setTransform(-MAX_REVEAL, true)
    } else {
      setOpen(false)
      setTransform(0, true)
    }
  }

  return (
    <div className="relative overflow-hidden rounded-2xl cv-card">
      {/* Actions révélées à droite (sous la carte) */}
      <div
        aria-hidden={!open}
        className="absolute inset-y-0 right-0 flex items-stretch gap-1 pl-2 pr-1 py-1"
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
            className="w-11 rounded-xl bg-blue-600 text-white flex flex-col items-center justify-center gap-0.5 text-[9px] font-black active:scale-95 transition cursor-pointer"
          >
            <Phone size={15} />
            <span>Appel</span>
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
            className="w-12 rounded-xl bg-emerald-600 text-white flex flex-col items-center justify-center gap-0.5 text-[9px] font-black active:scale-95 transition cursor-pointer"
          >
            <MessageCircle size={15} />
            <span>WA</span>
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
            className="w-12 rounded-xl bg-slate-900 text-white flex flex-col items-center justify-center gap-0.5 text-[9px] font-black active:scale-95 transition cursor-pointer"
          >
            <Wallet size={15} />
            <span>Payer</span>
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
