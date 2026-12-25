'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { Keyboard } from '@capacitor/keyboard'
import { ChevronLeft } from 'lucide-react'
import { hapticTap } from '@/lib/nativeHaptics'
import { popTopBackOverlay } from '@/lib/nativeOverlayStack'

const ROOT_PAGES = new Set(['/', '/login', '/profile-selection', '/hajj/dashboard', '/agence/dashboard'])
const EDGE_START_MAX_PX = 24
const SWIPE_TRIGGER_PX = 68

/**
 * Couche globale d'expérience mobile native :
 * 1. Masque automatiquement la barre de navigation basse lorsque le clavier virtuel s'ouvre
 *    (visualViewport + focus input) pour libérer tout l'écran lors des saisies.
 * 2. Geste natif "Swipe-Back" depuis le bord gauche sur les sous-pages (avec indicateur flèche + haptique).
 */
export default function NativeMobileExperience() {
  const pathname = usePathname()
  const router = useRouter()

  const [swipeProgress, setSwipeProgress] = useState(0)
  const [swipeY, setSwipeY] = useState(260)
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null)
  const swipeActiveRef = useRef(false)
  const hapticFiredRef = useRef(false)
  const progressRef = useRef(0)

  // 1. Détection d'ouverture du clavier virtuel mobile -> data-keyboard-open="1" sur <html>
  useEffect(() => {
    if (typeof window === 'undefined') return

    let baselineHeight = window.innerHeight
    let focusBlurTimer: number | null = null

    const isEditableElement = (el: Element | null): boolean => {
      if (!el) return false
      const tag = el.tagName
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true
      if (tag === 'INPUT') {
        const type = ((el as HTMLInputElement).type || 'text').toLowerCase()
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color'].includes(type)
      }
      return (el as HTMLElement).isContentEditable === true
    }

    const setKeyboardOpen = (open: boolean, heightPx = 0) => {
      if (open) {
        document.documentElement.setAttribute('data-keyboard-open', '1')
        if (heightPx > 0) {
          document.documentElement.style.setProperty('--keyboard-height', `${Math.round(heightPx)}px`)
        }
      } else {
        document.documentElement.removeAttribute('data-keyboard-open')
        document.documentElement.style.setProperty('--keyboard-height', '0px')
      }
    }

    // Priorité 1 : événements natifs instantanés @capacitor/keyboard sur Android/iOS APK
    const nativeHandles: Promise<PluginListenerHandle>[] = []
    if (Capacitor.isNativePlatform()) {
      nativeHandles.push(
        Keyboard.addListener('keyboardWillShow', (info) => setKeyboardOpen(true, info.keyboardHeight)),
        Keyboard.addListener('keyboardDidShow', (info) => setKeyboardOpen(true, info.keyboardHeight)),
        Keyboard.addListener('keyboardWillHide', () => setKeyboardOpen(false, 0)),
        Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false, 0)),
      )
    }

    const evaluateViewport = () => {
      if (window.innerWidth >= 1024) {
        setKeyboardOpen(false)
        return
      }
      const vv = window.visualViewport
      if (vv) {
        if (vv.height > baselineHeight) baselineHeight = vv.height
        const delta = baselineHeight - vv.height
        const inputFocused = isEditableElement(document.activeElement)
        setKeyboardOpen(delta > 130 && inputFocused)
      } else {
        setKeyboardOpen(isEditableElement(document.activeElement))
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      if (window.innerWidth >= 1024) return
      if (isEditableElement(e.target as Element | null)) {
        if (focusBlurTimer !== null) window.clearTimeout(focusBlurTimer)
        // Sur iOS PWA, visualViewport met ~80ms à se redimensionner après focus
        setKeyboardOpen(true)
        focusBlurTimer = window.setTimeout(evaluateViewport, 220)
      }
    }

    const onFocusOut = () => {
      if (focusBlurTimer !== null) window.clearTimeout(focusBlurTimer)
      focusBlurTimer = window.setTimeout(() => {
        if (!isEditableElement(document.activeElement)) {
          setKeyboardOpen(false)
        } else {
          evaluateViewport()
        }
      }, 120)
    }

    const onOrientationChange = () => {
      baselineHeight = window.innerHeight
      setKeyboardOpen(false)
    }

    const vv = window.visualViewport
    vv?.addEventListener('resize', evaluateViewport)
    window.addEventListener('orientationchange', onOrientationChange)
    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('focusout', onFocusOut, true)

    return () => {
      if (focusBlurTimer !== null) window.clearTimeout(focusBlurTimer)
      nativeHandles.forEach((p) => {
        void p.then((h) => h.remove()).catch(() => {})
      })
      vv?.removeEventListener('resize', evaluateViewport)
      window.removeEventListener('orientationchange', onOrientationChange)
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('focusout', onFocusOut, true)
      setKeyboardOpen(false, 0)
    }
  }, [])

  // 2. Geste natif "Swipe-Back" depuis le bord gauche (mobile uniquement, hors pages racines)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/'
    const isRoot = ROOT_PAGES.has(cleanPath)

    const resetSwipe = () => {
      swipeStartRef.current = null
      swipeActiveRef.current = false
      hapticFiredRef.current = false
      progressRef.current = 0
      setSwipeProgress(0)
    }

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 1024 || e.touches.length !== 1) return
      const t = e.touches[0]
      if (t.clientX > EDGE_START_MAX_PX) return
      if (isRoot) return
      swipeStartRef.current = { x: t.clientX, y: t.clientY }
      swipeActiveRef.current = false
      hapticFiredRef.current = false
      setSwipeY(Math.max(120, Math.min(window.innerHeight - 140, Math.round(t.clientY))))
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!swipeStartRef.current || e.touches.length !== 1) return
      const t = e.touches[0]
      const dx = t.clientX - swipeStartRef.current.x
      const dy = Math.abs(t.clientY - swipeStartRef.current.y)

      if (!swipeActiveRef.current) {
        if (dx < 10) return
        if (dy > dx * 0.75) {
          resetSwipe()
          return
        }
        swipeActiveRef.current = true
      }

      if (dx <= 0) {
        progressRef.current = 0
        setSwipeProgress(0)
        return
      }

      const p = Math.min(1, dx / SWIPE_TRIGGER_PX)
      progressRef.current = p
      setSwipeProgress(p)

      if (p >= 1 && !hapticFiredRef.current) {
        hapticFiredRef.current = true
        hapticTap()
      }
    }

    const onTouchEnd = () => {
      if (!swipeStartRef.current) return
      const triggered = swipeActiveRef.current && progressRef.current >= 1
      resetSwipe()
      if (triggered) {
        if (!popTopBackOverlay()) {
          router.back()
        }
      }
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    window.addEventListener('touchend', onTouchEnd, { passive: true })
    window.addEventListener('touchcancel', resetSwipe, { passive: true })

    return () => {
      window.removeEventListener('touchstart', onTouchStart)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('touchcancel', resetSwipe)
      resetSwipe()
    }
  }, [pathname, router])

  if (swipeProgress <= 0.05) return null

  const ready = swipeProgress >= 1

  return (
    <div
      aria-hidden="true"
      className="lg:hidden fixed left-0 z-[100002] pointer-events-none"
      style={{
        top: `${swipeY - 22}px`,
        transform: `translateX(${Math.round(swipeProgress * 22 - 14)}px) scale(${0.75 + swipeProgress * 0.25})`,
        opacity: Math.min(1, swipeProgress * 1.2),
      }}
    >
      <div
        className={`w-11 h-11 rounded-full shadow-xl border flex items-center justify-center backdrop-blur-md transition-colors ${
          ready
            ? 'bg-blue-600 text-white border-blue-400'
            : 'bg-white/95 text-slate-700 border-slate-200'
        }`}
      >
        <ChevronLeft size={22} strokeWidth={2.75} />
      </div>
    </div>
  )
}
