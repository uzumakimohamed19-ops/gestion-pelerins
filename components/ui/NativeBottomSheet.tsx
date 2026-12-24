'use client'

import React, { useCallback, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'

let openSheetCount = 0

function syncSheetScaleBack(delta: 1 | -1) {
  if (typeof document === 'undefined') return
  openSheetCount = Math.max(0, openSheetCount + delta)
  const root = document.documentElement
  if (openSheetCount > 0) {
    root.setAttribute('data-sheet-open', '1')
    root.style.setProperty('--sheet-drag-progress', '0')
  } else {
    root.removeAttribute('data-sheet-open')
    root.style.removeProperty('--sheet-drag-progress')
  }
}

export interface UseNativeSheetSwipeOptions {
  open: boolean
  onClose: () => void
  /** Actif uniquement sur mobile/tablette (< 1024px) par défaut */
  desktopEnabled?: boolean
  /** Distance minimale (px) pour fermer au relâchement */
  closeThreshold?: number
  /** Vitesse minimale vers le bas (px/ms) pour un flick rapide */
  velocityThreshold?: number
  /** Activer l'effet de profondeur iOS Scale-Back sur la page arrière */
  scaleBack?: boolean
}

/**
 * Moteur de swipe-to-dismiss 60/120 FPS 100 % GPU (zéro re-render React pendant le drag).
 * - Gère le relais transparent avec le scroll interne (scrollTop <= 1).
 * - Anime le tiroir en translate3d, le backdrop en opacity et la page arrière en scale-back.
 * - Met en surbrillance la poignée grabber dès que le doigt l'attrape.
 */
export function useNativeSheetSwipe({
  open,
  onClose,
  desktopEnabled = false,
  closeThreshold = 92,
  velocityThreshold = 0.42,
  scaleBack = true,
}: UseNativeSheetSwipeOptions) {
  const sheetRef = useRef<HTMLDivElement | null>(null)
  const backdropRef = useRef<HTMLDivElement | null>(null)
  const grabberRef = useRef<HTMLDivElement | null>(null)

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  const startYRef = useRef<number | null>(null)
  const startXRef = useRef<number | null>(null)
  const startTimeRef = useRef<number>(0)
  const lastYRef = useRef<number>(0)
  const lastTimeRef = useRef<number>(0)
  const dragYRef = useRef<number>(0)
  const isDraggingRef = useRef<boolean>(false)
  const thresholdHapticFiredRef = useRef<boolean>(false)
  const rafRef = useRef<number | null>(null)
  const closingRef = useRef<boolean>(false)

  // Effet de profondeur iOS Scale-Back sur le contenu arrière
  useEffect(() => {
    if (!open || !scaleBack) return
    syncSheetScaleBack(1)
    return () => {
      syncSheetScaleBack(-1)
    }
  }, [open, scaleBack])

  // Réinitialise la transformation quand le tiroir s'ouvre ou se ferme
  useEffect(() => {
    closingRef.current = false
    isDraggingRef.current = false
    dragYRef.current = 0
    if (sheetRef.current) {
      sheetRef.current.style.transition = ''
      sheetRef.current.style.transform = ''
      sheetRef.current.removeAttribute('data-dragging')
    }
    if (backdropRef.current) {
      backdropRef.current.style.transition = ''
      backdropRef.current.style.opacity = ''
    }
    if (grabberRef.current) {
      grabberRef.current.removeAttribute('data-dragging')
    }
  }, [open])

  const applyDragVisuals = useCallback((dy: number) => {
    const sheet = sheetRef.current
    if (!sheet) return
    const clamped = Math.max(0, dy)
    sheet.style.transform = `translate3d(0, ${clamped}px, 0)`

    const height = Math.max(260, sheet.offsetHeight || 420)
    const progress = Math.min(1, clamped / (height * 0.85))

    if (backdropRef.current) {
      backdropRef.current.style.opacity = String(Math.max(0.08, 1 - progress * 0.92))
    }
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--sheet-drag-progress', progress.toFixed(3))
    }
  }, [])

  const finishAndClose = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    const sheet = sheetRef.current
    const backdrop = backdropRef.current

    if (sheet) {
      sheet.style.transition = 'transform 220ms cubic-bezier(0.32, 0.72, 0, 1)'
      sheet.style.transform = 'translate3d(0, 105%, 0)'
      sheet.removeAttribute('data-dragging')
    }
    if (backdrop) {
      backdrop.style.transition = 'opacity 200ms ease-out'
      backdrop.style.opacity = '0'
    }
    if (grabberRef.current) {
      grabberRef.current.removeAttribute('data-dragging')
    }
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--sheet-drag-progress', '1')
    }

    hapticTap()
    window.setTimeout(() => {
      onCloseRef.current()
    }, 185)
  }, [])

  const resetToOpen = useCallback(() => {
    const sheet = sheetRef.current
    const backdrop = backdropRef.current
    if (sheet) {
      sheet.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
      sheet.style.transform = 'translate3d(0, 0, 0)'
      sheet.removeAttribute('data-dragging')
      window.setTimeout(() => {
        if (sheet && !isDraggingRef.current && !closingRef.current) {
          sheet.style.transition = ''
          sheet.style.transform = ''
        }
      }, 270)
    }
    if (backdrop) {
      backdrop.style.transition = 'opacity 220ms ease-out'
      backdrop.style.opacity = '1'
      window.setTimeout(() => {
        if (backdrop && !isDraggingRef.current && !closingRef.current) {
          backdrop.style.transition = ''
          backdrop.style.opacity = ''
        }
      }, 240)
    }
    if (grabberRef.current) {
      grabberRef.current.removeAttribute('data-dragging')
    }
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--sheet-drag-progress', '0')
    }
  }, [])

  const onTouchStart = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (!open || closingRef.current || e.touches.length !== 1) return
      if (!desktopEnabled && typeof window !== 'undefined' && window.innerWidth >= 1024) return

      // Vérifie si l'utilisateur touche dans un conteneur interne déjà scrollé
      const target = e.target as HTMLElement | null
      const isHandle = Boolean(target?.closest('[data-sheet-handle="true"]'))
      if (!isHandle) {
        let node: HTMLElement | null = target
        while (node && node !== sheetRef.current) {
          if (node.scrollTop > 2 && node.scrollHeight > node.clientHeight + 2) {
            startYRef.current = null
            return
          }
          node = node.parentElement
        }
        if (sheetRef.current && sheetRef.current.scrollTop > 2) {
          startYRef.current = null
          return
        }
      }

      const touch = e.touches[0]
      startYRef.current = touch.clientY
      startXRef.current = touch.clientX
      startTimeRef.current = performance.now()
      lastYRef.current = touch.clientY
      lastTimeRef.current = startTimeRef.current
      dragYRef.current = 0
      isDraggingRef.current = false
      thresholdHapticFiredRef.current = false
    },
    [open, desktopEnabled]
  )

  const onTouchMove = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (startYRef.current === null || startXRef.current === null || e.touches.length !== 1) return
      const touch = e.touches[0]
      const dy = touch.clientY - startYRef.current
      const dx = Math.abs(touch.clientX - startXRef.current)

      if (!isDraggingRef.current) {
        // Attendre un geste vertical franc vers le bas avant d'engager le glissement
        if (dy < 7) return
        if (dx > dy * 0.85) {
          startYRef.current = null
          return
        }
        isDraggingRef.current = true
        if (sheetRef.current) {
          sheetRef.current.style.transition = 'none'
          sheetRef.current.setAttribute('data-dragging', '1')
        }
        if (backdropRef.current) {
          backdropRef.current.style.transition = 'none'
        }
        if (grabberRef.current) {
          grabberRef.current.setAttribute('data-dragging', '1')
        }
      }

      const clampedDy = Math.max(0, dy)
      dragYRef.current = clampedDy
      lastYRef.current = touch.clientY
      lastTimeRef.current = performance.now()

      if (clampedDy >= closeThreshold && !thresholdHapticFiredRef.current) {
        thresholdHapticFiredRef.current = true
        hapticImpact('light')
      }

      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null
          applyDragVisuals(dragYRef.current)
        })
      }
    },
    [applyDragVisuals, closeThreshold]
  )

  const onTouchEnd = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (!isDraggingRef.current) {
      startYRef.current = null
      startXRef.current = null
      return
    }

    const totalDy = dragYRef.current
    const elapsed = Math.max(16, performance.now() - startTimeRef.current)
    const velocity = totalDy / elapsed

    isDraggingRef.current = false
    startYRef.current = null
    startXRef.current = null

    if (totalDy >= closeThreshold || (totalDy >= 38 && velocity >= velocityThreshold)) {
      finishAndClose()
    } else {
      resetToOpen()
    }
  }, [closeThreshold, velocityThreshold, finishAndClose, resetToOpen])

  return {
    sheetRef,
    backdropRef,
    grabberRef,
    closeWithAnimation: finishAndClose,
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    },
  }
}

/**
 * Poignée de tiroir réactive au toucher (Interactive Grabber Pill).
 */
export function NativeSheetGrabber({
  grabberRef,
  className = '',
}: {
  grabberRef?: React.RefObject<HTMLDivElement | null>
  className?: string
}) {
  return (
    <div
      data-sheet-handle="true"
      className={`w-full flex justify-center pt-2.5 pb-2 shrink-0 cursor-grab active:cursor-grabbing ${className}`}
    >
      <div
        ref={grabberRef}
        className="ap-sheet-grabber w-11 h-1.5 rounded-full bg-slate-300 dark:bg-[#2E3545] transition-all duration-150"
      />
    </div>
  )
}

/**
 * Bouton « Fermer » ergonomique en bas de chaque tiroir (zone pouce + safe area).
 */
export function NativeSheetCloseFooter({
  onClose,
  label = 'Fermer',
  className = '',
  children,
}: {
  onClose: () => void
  label?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <div
      className={`shrink-0 border-t border-slate-100 dark:border-[#222733] bg-white/95 dark:bg-[#161920]/95 backdrop-blur-md px-4 pt-3 ${className}`}
      style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
    >
      {children ? <div className="mb-2.5">{children}</div> : null}
      <button
        type="button"
        onClick={() => {
          hapticTap()
          onClose()
        }}
        className="w-full h-11 rounded-2xl bg-slate-100 hover:bg-slate-200/80 dark:bg-[#1E222B] dark:hover:bg-[#252A36] border border-slate-200/70 dark:border-[#2A303E] text-slate-700 dark:text-[#E2E8F0] font-bold text-xs tracking-wide inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer"
      >
        <X size={15} strokeWidth={2.2} />
        <span>{label}</span>
      </button>
    </div>
  )
}

/**
 * Conteneur complet de tiroir mobile / modale PC prêt à l'emploi (60 FPS + bouton Fermer).
 */
export function NativeBottomSheet({
  open,
  onClose,
  children,
  maxWidthClass = 'sm:max-w-lg',
  maxHeightClass = 'max-h-[90dvh] sm:max-h-[85vh]',
  zIndexClass = 'z-[9995]',
  showCloseFooter = true,
  closeLabel = 'Fermer',
  footerExtra,
  contentClassName = '',
}: {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  maxWidthClass?: string
  maxHeightClass?: string
  zIndexClass?: string
  showCloseFooter?: boolean
  closeLabel?: string
  footerExtra?: React.ReactNode
  contentClassName?: string
}) {
  useRegisterBackOverlay(open, onClose)
  useLockBodyScroll(open)

  const { sheetRef, backdropRef, grabberRef, closeWithAnimation, swipeHandlers } =
    useNativeSheetSwipe({ open, onClose })

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center sm:p-4`}>
      <div
        ref={backdropRef}
        onClick={closeWithAnimation}
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs transition-opacity duration-200 animate-in fade-in"
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        {...swipeHandlers}
        style={{ willChange: 'transform' }}
        className={`relative z-10 w-full ${maxWidthClass} ${maxHeightClass} bg-white dark:bg-[#161920] rounded-t-[2rem] sm:rounded-3xl border-t sm:border border-slate-200/80 dark:border-[#242935] shadow-2xl dark:shadow-none flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 ${contentClassName}`}
      >
        <NativeSheetGrabber grabberRef={grabberRef} className="sm:hidden" />
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</div>
        {showCloseFooter && (
          <NativeSheetCloseFooter onClose={closeWithAnimation} label={closeLabel}>
            {footerExtra}
          </NativeSheetCloseFooter>
        )}
      </div>
    </div>
  )
}
