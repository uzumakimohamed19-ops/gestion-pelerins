'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'

interface ResolvedStatusBar {
  statusColor: string
  bodyBg: string
  isDarkBar: boolean
  appDark: boolean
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
 * Évite les erreurs d'échantillonnage DOM (splash screen, dégradés oklch, boutons).
 */
function resolveRouteColors(pathname: string | null): ResolvedStatusBar {
  const clean = (pathname || '/').replace(/\/+$/, '') || '/'
  const appDark = isAppDarkMode(pathname)
  const isMobile = typeof window !== 'undefined' ? window.innerWidth < 768 : true

  let bodyBg = '#f8fafc'
  let statusColor = '#ffffff'

  if (clean === '/') {
    bodyBg = appDark ? '#202124' : '#f9fafb'
    statusColor = appDark ? '#202124' : '#f9fafb'
  } else if (clean === '/login') {
    bodyBg = appDark ? '#202124' : '#f4f6f8'
    statusColor = appDark ? '#202124' : '#f4f6f8'
  } else if (clean === '/profile-selection') {
    bodyBg = appDark ? '#202124' : '#f8fafc'
    statusColor = appDark ? '#202124' : '#f8fafc'
  } else if (clean.startsWith('/agence')) {
    bodyBg = appDark ? '#000000' : '#fbfbfb'
    if (clean === '/agence' || clean === '/agence/dashboard') {
      // Mobile hero sombre (#1e293b en clair / #1c1c1e en sombre)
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
    bodyBg = appDark ? '#202124' : '#f8fafc'
    if (clean === '/hajj' || clean === '/hajj/dashboard' || clean === '/hajj/dash') {
      statusColor = isMobile ? '#2563eb' : appDark ? '#303134' : '#ffffff'
    } else if (clean === '/hajj/repartition-hotels') {
      statusColor = isMobile ? '#2563eb' : appDark ? '#202124' : '#f8fafc'
    } else if (
      clean === '/hajj/liste-pelerins' ||
      clean === '/hajj/ajouter-pelerin' ||
      clean === '/hajj/comptabilite' ||
      clean === '/hajj/virements' ||
      clean === '/hajj/etat-general' ||
      clean.startsWith('/hajj/pelerin') ||
      clean.startsWith('/hajj/modifier-pelerin')
    ) {
      statusColor = appDark ? '#303134' : '#ffffff'
    } else {
      // /hajj/documents, /hajj/nusuk, /hajj/admin*
      statusColor = appDark ? '#202124' : '#f8fafc'
    }
  } else {
    bodyBg = appDark ? '#202124' : '#f8fafc'
    statusColor = appDark ? '#202124' : '#ffffff'
  }

  // Surcharge explicite si une modale plein écran (ex : caméra noire) est ouverte
  const overrideColor = getActiveOverrideColor()
  if (overrideColor) {
    statusColor = overrideColor
  }

  const normalizedStatus = normalizeHex(statusColor)
  const normalizedBody = normalizeHex(bodyBg)
  const isDarkBar = hexToLuminance(normalizedStatus) < 0.56

  return {
    statusColor: normalizedStatus,
    bodyBg: normalizedBody,
    isDarkBar,
    appDark,
  }
}

/**
 * Remplace intégralement les balises <meta name="theme-color"> par un nœud neuf.
 * Indispensable sur iOS 15–18+ (Safari & PWA standalone) et Android Chrome PWA :
 * la simple mutation setAttribute('content', ...) est souvent ignorée par WebKit/Chromium.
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

export default function TopBarContainer() {
  const pathname = usePathname()
  const lastAppliedRef = useRef<string | null>(null)
  const capacitorInitRef = useRef(false)
  const debounceRef = useRef<number | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncStatusBar = (forceRepaint = false) => {
      const resolved = resolveRouteColors(pathname)
      const key = `${resolved.statusColor}|${resolved.bodyBg}|${resolved.isDarkBar}|${resolved.appDark}`

      if (!forceRepaint && lastAppliedRef.current === key) return
      lastAppliedRef.current = key

      // 1. Variables CSS consommées par le bandeau safe-area et le document
      const root = document.documentElement
      root.style.setProperty('--status-bar-bg', resolved.statusColor)
      root.style.setProperty('--page-body-bg', resolved.bodyBg)
      root.style.colorScheme = resolved.appDark ? 'dark' : 'light'

      // 2. html prend la couleur de l'en-tête (raccord 100 % sans ligne sur iOS Safari & PWA),
      //    body prend la couleur neutre du corps de page (zéro bande bleue en bas de page).
      root.style.setProperty('background-color', resolved.statusColor, 'important')
      document.body.style.setProperty('background-color', resolved.bodyBg, 'important')

      // 3. Remplacement propre du nœud <meta name="theme-color"> (iOS PWA/Safari + Android PWA/Chrome)
      replaceThemeColorMeta(resolved.statusColor)

      // 4. Garder apple-mobile-web-app-status-bar-style STABLE sur "default"
      //    (iOS 15+ adapte alors automatiquement la couleur de fond via theme-color
      //     ET choisit automatiquement icônes noires sur clair / blanches sur bleu ou sombre)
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

      // 5. Barre de statut native Capacitor (Android APK & iOS natif)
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
            }
            // Style.Dark => icônes blanches (fond bleu/sombre)
            // Style.Light => icônes noires (fond blanc/clair)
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

    // Observe les changements de thème clair/sombre sur <html>
    const htmlObserver = new MutationObserver(() => scheduleSync(20, true))
    htmlObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })

    // Observe l'ouverture/fermeture de modales plein écran (data-status-bar-color)
    const bodyObserver = new MutationObserver(() => scheduleSync(30, false))
    bodyObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-status-bar-color'],
    })

    const onThemeChange = () => scheduleSync(20, true)
    const onResize = () => scheduleSync(60, false)
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        scheduleSync(20, true)
      }
    }
    const onPageShow = () => scheduleSync(20, true)

    window.addEventListener('theme-change', onThemeChange)
    window.addEventListener('storage', onThemeChange)
    window.addEventListener('resize', onResize, { passive: true })
    window.addEventListener('pageshow', onPageShow)
    document.addEventListener('visibilitychange', onResume)

    return () => {
      cancelAnimationFrame(rafId)
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current)
      htmlObserver.disconnect()
      bodyObserver.disconnect()
      window.removeEventListener('theme-change', onThemeChange)
      window.removeEventListener('storage', onThemeChange)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pageshow', onPageShow)
      document.removeEventListener('visibilitychange', onResume)
    }
  }, [pathname])

  // Bandeau global unique de safe-area haute (iOS encoche/Dynamic Island, Android edge-to-edge)
  // Couvre TOUTES les routes (/, /login, /profile-selection, /hajj/*, /agence/*) sans doublon.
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
