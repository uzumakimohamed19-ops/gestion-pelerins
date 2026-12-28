'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { syncAndroidNavBarTheme } from '@/lib/nativeBridge'

interface ResolvedStatusBar {
  statusColor: string
  bodyBg: string
  isDarkBar: boolean
  appDark: boolean
  isIOS: boolean
}

function hexToLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim()
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6)
  if (full.length !== 6) return 1
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 1
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

function normalizeHex(raw: string | null | undefined, fallback = '#ffffff'): string {
  if (!raw) return fallback
  const v = raw.trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(v)) return v
  if (/^#[0-9a-f]{3}$/.test(v)) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`
  }
  return fallback
}

function isAppDarkMode(pathname: string | null): boolean {
  if (typeof document === 'undefined') return false
  const clean = (pathname || '/').replace(/\/+$/, '') || '/'
  if (clean.startsWith('/agence')) {
    try {
      return localStorage.getItem('compta_theme_dark') === 'true'
    } catch {
      return false
    }
  }
  return document.documentElement.classList.contains('dark')
}

function isSystemDarkMode(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

function detectPlatformWeb(): { isAndroidWeb: boolean; isIOS: boolean } {
  if (typeof navigator === 'undefined') return { isAndroidWeb: false, isIOS: false }
  const ua = navigator.userAgent || ''
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isAndroidWeb = !Capacitor.isNativePlatform() && /Android/i.test(ua)
  return { isAndroidWeb, isIOS }
}

/**
 * Détecte une surcouche plein écran active qui déclare explicitement
 * data-status-bar-color="#000000" (ex : caméra de scan passeport).
 */
function getActiveOverrideColor(): string | null {
  if (typeof document === 'undefined') return null
  const nodes = document.querySelectorAll<HTMLElement>('[data-status-bar-color]')
  if (nodes.length === 0) return null
  for (let i = nodes.length - 1; i >= 0; i--) {
    const el = nodes[i]
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    const raw = el.getAttribute('data-status-bar-color')
    if (raw) return normalizeHex(raw)
  }
  return null
}

/**
 * Carte déterministe 100 % exacte de la couleur de l'en-tête et du corps
 * pour chaque route de l'application (Mobile & Desktop, Clair & Sombre).
 */
function resolveRouteColors(pathname: string | null): ResolvedStatusBar {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/'
  const appDark = isAppDarkMode(pathname)
  const isMobile = typeof window !== 'undefined' ? window.innerWidth < 768 : true
  const { isAndroidWeb, isIOS } = detectPlatformWeb()

  let bodyBg = '#f8fafc'
  let statusColor = '#ffffff'

  if (clean === '/') {
    bodyBg = appDark ? '#0e1014' : '#f9fafb'
    statusColor = appDark ? '#0e1014' : '#f9fafb'
  } else if (clean === '/login') {
    bodyBg = appDark ? '#0e1014' : '#f4f6f8'
    statusColor = appDark ? '#0e1014' : '#f4f6f8'
  } else if (clean === '/profile-selection') {
    bodyBg = appDark ? '#0e1014' : '#f8fafc'
    statusColor = appDark ? '#0e1014' : '#f8fafc'
  } else if (clean.startsWith('/agence')) {
    bodyBg = appDark ? '#000000' : '#fbfbfb'
    if (clean === '/agence' || clean === '/agence/dashboard') {
      statusColor = isMobile
        ? appDark
          ? '#1c1c1e'
          : '#1e293b'
        : appDark
          ? '#000000'
          : '#fbfbfb'
    } else if (clean === '/agence/compta') {
      statusColor = appDark ? '#161618' : '#fafbfd'
    } else if (
      clean === '/agence/nouvelle-operation' ||
      clean === '/agence/journal' ||
      clean === '/agence/contact' ||
      clean === '/agence/configuration'
    ) {
      statusColor = appDark ? '#161618' : '#ffffff'
    } else {
      statusColor = appDark ? '#000000' : '#fbfbfb'
    }
  } else if (clean.startsWith('/hajj')) {
    bodyBg = appDark ? '#0e1014' : '#f8f9fb'
    if (clean === '/hajj' || clean === '/hajj/dashboard' || clean === '/hajj/dash') {
      statusColor = isMobile ? '#2563eb' : appDark ? '#0e1014' : '#ffffff'
    } else if (clean === '/hajj/repartition-hotels') {
      statusColor = isMobile ? '#2563eb' : appDark ? '#0e1014' : '#f8fafc'
    } else if (
      clean === '/hajj/liste-pelerins' ||
      clean === '/hajj/ajouter-pelerin' ||
      clean === '/hajj/comptabilite' ||
      clean === '/hajj/virements' ||
      clean === '/hajj/etat-general' ||
      clean.startsWith('/hajj/pelerin') ||
      clean.startsWith('/hajj/modifier-pelerin')
    ) {
      statusColor = appDark ? '#161920' : '#ffffff'
    } else {
      statusColor = appDark ? '#0e1014' : '#f8fafc'
    }
  } else {
    bodyBg = appDark ? '#0e1014' : '#f8fafc'
    statusColor = appDark ? '#0e1014' : '#ffffff'
  }

  // Surcharge explicite si une modale plein écran (ex : caméra noire) est ouverte
  const overrideColor = getActiveOverrideColor()
  if (overrideColor) {
    statusColor = overrideColor
  }

  let normalizedStatus = normalizeHex(statusColor)
  const normalizedBody = normalizeHex(bodyBg)
  let isDarkBar = hexToLuminance(normalizedStatus) < 0.56

  // 🛡️ FIX ANDROID PWA MODE SOMBRE :
  // Sur Android Web/PWA (Chrome/Samsung/MIUI/HyperOS), lorsque le téléphone est en
  // mode sombre système (prefers-color-scheme: dark), Android garde les icônes système
  // (heure, Wi-Fi, batterie) en BLANC même si theme-color est blanc → icônes invisibles !
  // On bascule alors la barre de statut en ardoise foncée (#0f172a, assortie aux cartes
  // sombres de l'appli) UNIQUEMENT sur Android Web/PWA en mode sombre + en-tête clair.
  // En mode clair Android, sur iOS, et sur APK Capacitor natif, la couleur claire reste intacte.
  if (isAndroidWeb && isSystemDarkMode() && !appDark && !isDarkBar) {
    normalizedStatus = '#0f172a'
    isDarkBar = true
  }

  return {
    statusColor: normalizedStatus,
    bodyBg: normalizedBody,
    isDarkBar,
    appDark,
    isIOS,
  }
}

/**
 * Remplace intégralement les balises <meta name="theme-color"> par un nœud neuf.
 * Force le rafraîchissement immédiat sur iOS Safari/PWA et Android Chrome PWA.
 */
function replaceThemeColorMeta(hexColor: string) {
  const head = document.head
  if (!head) return
  const existing = head.querySelectorAll('meta[name="theme-color"]')
  existing.forEach((node) => node.remove())

  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  meta.content = hexColor
  meta.setAttribute('data-ap-theme-color', 'true')
  head.appendChild(meta)
}

/**
 * Déclenche une synchronisation légère de la barre de statut
 * (appelé uniquement à l'ouverture/fermeture des modales plein écran noires, zéro MutationObserver lourd).
 */
export function notifyStatusBarChange(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('agencepro:status-bar-sync'))
  }
}

export default function TopBarContainer() {
  const pathname = usePathname()
  const lastAppliedRef = useRef<string | null>(null)
  const capacitorInitRef = useRef(false)
  const debounceRef = useRef<number | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncStatusBar = (forceRepaint = false) => {
      const resolved = resolveRouteColors(pathname)
      const key = `${resolved.statusColor}|${resolved.bodyBg}|${resolved.isDarkBar}|${resolved.appDark}|${resolved.isIOS}`

      if (!forceRepaint && lastAppliedRef.current === key) return
      lastAppliedRef.current = key

      const root = document.documentElement
      root.style.setProperty('--status-bar-bg', resolved.statusColor)
      root.style.setProperty('--page-body-bg', resolved.bodyBg)
      root.style.colorScheme = resolved.appDark ? 'dark' : 'light'

      // 🍎 FIX iOS 26 LIQUID GLASS / SAFARI PWA (SANS DOUBLE FOND BLEU EN BAS) :
      // - html garde statusColor pour que la barre de statut et Liquid Glass en haut
      //   restent parfaitement assortis à l'en-tête.
      // - body utilise bodyBg comme fond principal, et uniquement sur la bande haute
      //   (0..110px) statusColor sur iOS lorsque le header est coloré, afin qu'aucune
      //   bande bleue ne transparaisse jamais derrière la barre de navigation du bas.
      root.style.setProperty('background-color', resolved.statusColor, 'important')
      document.body.style.setProperty('background-color', resolved.bodyBg, 'important')
      if (resolved.isIOS && resolved.statusColor !== resolved.bodyBg) {
        document.body.style.setProperty(
          'background-image',
          `linear-gradient(to bottom, ${resolved.statusColor} 0px, ${resolved.statusColor} 110px, ${resolved.bodyBg} 110px, ${resolved.bodyBg} 100%)`,
          'important'
        )
        document.body.style.setProperty('background-repeat', 'no-repeat', 'important')
        document.body.style.setProperty('background-attachment', 'scroll', 'important')
      } else {
        document.body.style.removeProperty('background-image')
        document.body.style.removeProperty('background-repeat')
        document.body.style.removeProperty('background-attachment')
      }

      // Remplacement propre du nœud <meta name="theme-color">
      replaceThemeColorMeta(resolved.statusColor)

      // Maintien stable de apple-mobile-web-app-status-bar-style sur "default"
      let appleMeta = document.querySelector<HTMLMetaElement>(
        'meta[name="apple-mobile-web-app-status-bar-style"]'
      )
      if (!appleMeta) {
        appleMeta = document.createElement('meta')
        appleMeta.name = 'apple-mobile-web-app-status-bar-style'
        appleMeta.content = 'default'
        document.head.appendChild(appleMeta)
      } else if (appleMeta.content !== 'default') {
        appleMeta.content = 'default'
      }

      // Barre de statut native Capacitor (Android APK & iOS natif)
      if (Capacitor.isNativePlatform()) {
        const platform = Capacitor.getPlatform()
        ;(async () => {
          try {
            if (!capacitorInitRef.current) {
              capacitorInitRef.current = true
              await StatusBar.setOverlaysWebView({
                overlay: platform === 'ios',
              })
            }
            if (platform === 'android') {
              await StatusBar.setBackgroundColor({ color: resolved.statusColor })
              syncAndroidNavBarTheme(resolved.appDark)
            }
            await StatusBar.setStyle({
              style: resolved.isDarkBar ? Style.Dark : Style.Light,
            })
          } catch {
            // ignore on unsupported environments
          }
        })()
      }
    }

    const scheduleSync = (delay = 35, forceRepaint = false) => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current)
      debounceRef.current = window.setTimeout(() => {
        debounceRef.current = null
        requestAnimationFrame(() => syncStatusBar(forceRepaint))
      }, delay)
    }

    // Application immédiate à 0 ms dès le changement de route
    syncStatusBar(true)
    const rafId = requestAnimationFrame(() => syncStatusBar(false))

    const htmlObserver = new MutationObserver(() => scheduleSync(20, true))
    htmlObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })

    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    const onThemeChange = () => scheduleSync(20, true)
    const onStatusBarEvent = () => scheduleSync(10, false)
    const onResize = () => scheduleSync(60, false)
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        scheduleSync(20, true)
      }
    }
    const onPageShow = () => scheduleSync(20, true)

    mq?.addEventListener?.('change', onThemeChange)
    window.addEventListener('agencepro:status-bar-sync', onStatusBarEvent)
    window.addEventListener('theme-change', onThemeChange)
    window.addEventListener('storage', onThemeChange)
    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('pageshow', onPageShow)
    document.addEventListener('visibilitychange', onResume)

    return () => {
      cancelAnimationFrame(rafId)
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current)
      htmlObserver.disconnect()
      mq?.removeEventListener?.('change', onThemeChange)
      window.removeEventListener('agencepro:status-bar-sync', onStatusBarEvent)
      window.removeEventListener('theme-change', onThemeChange)
      window.removeEventListener('storage', onThemeChange)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pageshow', onPageShow)
      document.removeEventListener('visibilitychange', onResume)
    }
  }, [pathname])

  return (
    <div
      data-status-bar-guard="true"
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 z-[9998] pointer-events-none lg:hidden"
      style={{
        height: 'env(safe-area-inset-top)',
        backgroundColor: 'var(--status-bar-bg, #ffffff)',
      }}
    />
  )
}
