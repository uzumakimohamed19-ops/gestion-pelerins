/* eslint-disable @next/next/no-img-element */
'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Loader2, RotateCcw, Share2, X, ZoomIn, ZoomOut } from 'lucide-react'
import { hapticError, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { saveBlobToDevice, shareBlobNatively } from '@/lib/nativeShare'
import { nativeToast } from '@/lib/nativeFeedback'
import { notifyStatusBarChange } from '@/components/TopBarContainer'

interface NativeImageLightboxProps {
  open: boolean
  src: string | null
  title?: string
  fileName?: string
  onClose: () => void
}

function getTouchDistance(touches: React.TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX
  const dy = touches[0].clientY - touches[1].clientY
  return Math.hypot(dx, dy)
}

/**
 * Visionneuse plein écran style WhatsApp / Photos native :
 * - Pinch-to-zoom à 2 doigts (1x à 4x)
 * - Double-tap pour zoomer / dézoomer instantanément
 * - Déplacement (pan) quand zoomé
 * - Glisser vers le bas (swipe-to-close) à 1x pour fermer
 * - Boutons directs Enregistrer (sans partage) & Partager
 */
export default function NativeImageLightbox({
  open,
  src,
  title = 'Document',
  fileName = 'document.jpg',
  onClose,
}: NativeImageLightboxProps) {
  const [mounted, setMounted] = useState(false)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [dismissY, setDismissY] = useState(0)
  const [busyAction, setBusyAction] = useState<'save' | 'share' | null>(null)

  const pinchStartDistRef = useRef<number | null>(null)
  const pinchStartScaleRef = useRef(1)
  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const lastTapAtRef = useRef(0)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (open) {
      setScale(1)
      setOffset({ x: 0, y: 0 })
      setDismissY(0)
    }
    notifyStatusBarChange()
    return () => notifyStatusBarChange()
  }, [open, src])

  useRegisterBackOverlay(open, onClose)
  useLockBodyScroll(open)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!mounted || !open || !src) return null

  const resetZoom = () => {
    hapticTap()
    setScale(1)
    setOffset({ x: 0, y: 0 })
    setDismissY(0)
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches)
      pinchStartScaleRef.current = scale
      dragStartRef.current = null
      return
    }
    if (e.touches.length === 1) {
      const now = Date.now()
      if (now - lastTapAtRef.current < 280) {
        lastTapAtRef.current = 0
        hapticTap()
        if (scale > 1.2) {
          setScale(1)
          setOffset({ x: 0, y: 0 })
        } else {
          setScale(2.4)
          setOffset({ x: 0, y: 0 })
        }
        return
      }
      lastTapAtRef.current = now
      dragStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        ox: offset.x,
        oy: offset.y,
      }
    }
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches)
      const next = Math.max(1, Math.min(4, pinchStartScaleRef.current * (dist / pinchStartDistRef.current)))
      setScale(next)
      if (next <= 1.02) setOffset({ x: 0, y: 0 })
      return
    }
    if (e.touches.length === 1 && dragStartRef.current) {
      const dx = e.touches[0].clientX - dragStartRef.current.x
      const dy = e.touches[0].clientY - dragStartRef.current.y
      if (scale > 1.05) {
        const limit = (scale - 1) * 180
        setOffset({
          x: Math.max(-limit, Math.min(limit, dragStartRef.current.ox + dx)),
          y: Math.max(-limit, Math.min(limit, dragStartRef.current.oy + dy)),
        })
      } else if (dy > 0) {
        setDismissY(dy)
      }
    }
  }

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null
    dragStartRef.current = null
    if (dismissY > 110) {
      hapticTap()
      onClose()
      return
    }
    if (dismissY !== 0) setDismissY(0)
    if (scale < 1.05) {
      setScale(1)
      setOffset({ x: 0, y: 0 })
    }
  }

  const fetchImageBlob = async (): Promise<Blob | null> => {
    try {
      const res = await fetch(src, { mode: 'cors' })
      if (!res.ok) return null
      return await res.blob()
    } catch {
      return null
    }
  }

  const handleSave = async () => {
    if (busyAction) return
    setBusyAction('save')
    try {
      const blob = await fetchImageBlob()
      if (!blob) throw new Error('Téléchargement impossible')
      await saveBlobToDevice({ blob, fileName, mimeType: blob.type || 'image/jpeg' })
      hapticSuccess()
      nativeToast('Image enregistrée dans vos fichiers', 'success')
    } catch {
      hapticError()
      nativeToast("Impossible d'enregistrer l'image", 'error')
    } finally {
      setBusyAction(null)
    }
  }

  const handleShare = async () => {
    if (busyAction) return
    setBusyAction('share')
    try {
      const blob = await fetchImageBlob()
      if (!blob) throw new Error('Partage impossible')
      const res = await shareBlobNatively({
        blob,
        fileName,
        title,
        mimeType: blob.type || 'image/jpeg',
      })
      if (res === 'shared' || res === 'downloaded') {
        hapticSuccess()
      }
    } catch {
      hapticError()
      nativeToast("Impossible de partager l'image", 'error')
    } finally {
      setBusyAction(null)
    }
  }

  const backdropAlpha = Math.max(0.35, 0.96 - dismissY / 380)

  return createPortal(
    <div
      data-status-bar-color="#000000"
      className="fixed inset-0 z-[100000] flex flex-col select-none text-white touch-none"
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropAlpha})` }}
    >
      {/* Barre supérieure */}
      <div
        className="shrink-0 px-4 pb-3 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between gap-2 z-20"
        style={{ paddingTop: 'max(0.85rem, env(safe-area-inset-top))' }}
      >
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-black truncate">{title}</p>
          <p className="text-[10px] text-white/60 font-medium">
            Pincez ou double-tapez pour zoomer • Glissez vers le bas pour fermer
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticTap()
            onClose()
          }}
          aria-label="Fermer"
          className="w-10 h-10 rounded-full bg-white/15 active:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X size={20} />
        </button>
      </div>

      {/* Zone image interactive */}
      <div
        className="flex-1 flex items-center justify-center overflow-hidden p-3"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        <img
          src={src}
          alt={title}
          draggable={false}
          className="max-h-full max-w-full object-contain rounded-lg transition-transform duration-75 will-change-transform"
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y + dismissY}px, 0) scale(${scale})`,
          }}
        />
      </div>

      {/* Barre d'actions inférieure */}
      <div
        className="shrink-0 px-4 pt-3 bg-gradient-to-t from-black/85 to-transparent flex items-center justify-between gap-2 z-20"
        style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              hapticTap()
              setScale((s) => Math.max(1, Number((s - 0.5).toFixed(2))))
            }}
            className="w-9 h-9 rounded-full bg-white/15 active:bg-white/25 flex items-center justify-center cursor-pointer"
            aria-label="Dézoomer"
          >
            <ZoomOut size={16} />
          </button>
          <button
            type="button"
            onClick={resetZoom}
            className="px-2.5 h-9 rounded-full bg-white/15 active:bg-white/25 text-[11px] font-black tabular-nums flex items-center gap-1 cursor-pointer"
            aria-label="Réinitialiser le zoom"
          >
            <RotateCcw size={13} />
            <span>{Math.round(scale * 100)}%</span>
          </button>
          <button
            type="button"
            onClick={() => {
              hapticTap()
              setScale((s) => Math.min(4, Number((s + 0.5).toFixed(2))))
            }}
            className="w-9 h-9 rounded-full bg-white/15 active:bg-white/25 flex items-center justify-center cursor-pointer"
            aria-label="Zoomer"
          >
            <ZoomIn size={16} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleSave}
            className="h-10 px-3.5 rounded-full bg-blue-600 active:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {busyAction === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
            <span>Enregistrer</span>
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleShare}
            className="h-10 px-3.5 rounded-full bg-emerald-600 active:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {busyAction === 'share' ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
            <span>Partager</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
