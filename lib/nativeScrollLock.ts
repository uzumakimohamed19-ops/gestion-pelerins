'use client'

import { useEffect } from 'react'

let lockCount = 0
let savedScrollY = 0
let prevHtmlOverflow = ''
let prevHtmlOverscroll = ''
let prevBodyOverflow = ''
let prevBodyPosition = ''
let prevBodyTop = ''
let prevBodyLeft = ''
let prevBodyRight = ''
let prevBodyWidth = ''
let prevBodyOverscroll = ''

/**
 * Verrouille strictement le scroll de l'arrière-plan (iOS Safari/PWA + Android Chrome + Capacitor)
 * avec compteur de référence pour supporter les modales/tiroirs empilés,
 * et restaure la position exacte au pixel près à la fermeture (zéro saut en haut de page).
 */
export function lockBodyScroll(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }

  lockCount++
  if (lockCount === 1) {
    const html = document.documentElement
    const body = document.body

    savedScrollY = window.scrollY || html.scrollTop || body.scrollTop || 0

    prevHtmlOverflow = html.style.overflow
    prevHtmlOverscroll = html.style.overscrollBehavior
    prevBodyOverflow = body.style.overflow
    prevBodyPosition = body.style.position
    prevBodyTop = body.style.top
    prevBodyLeft = body.style.left
    prevBodyRight = body.style.right
    prevBodyWidth = body.style.width
    prevBodyOverscroll = body.style.overscrollBehavior

    html.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'

    body.style.overflow = 'hidden'
    body.style.overscrollBehavior = 'none'
    body.style.position = 'fixed'
    body.style.top = `-${savedScrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
  }

  let released = false
  return () => {
    if (released) return
    released = true
    lockCount = Math.max(0, lockCount - 1)
    if (lockCount === 0) {
      const html = document.documentElement
      const body = document.body

      html.style.overflow = prevHtmlOverflow
      html.style.overscrollBehavior = prevHtmlOverscroll
      body.style.overflow = prevBodyOverflow
      body.style.position = prevBodyPosition
      body.style.top = prevBodyTop
      body.style.left = prevBodyLeft
      body.style.right = prevBodyRight
      body.style.width = prevBodyWidth
      body.style.overscrollBehavior = prevBodyOverscroll

      window.scrollTo({ top: savedScrollY, left: 0, behavior: 'instant' as ScrollBehavior })
    }
  }
}

/**
 * Hook React à appeler dans toute modale, bottom sheet ou tiroir mobile.
 */
export function useLockBodyScroll(locked: boolean): void {
  useEffect(() => {
    if (!locked) return
    return lockBodyScroll()
  }, [locked])
}
