'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

export type ThemeMode = 'light' | 'dark'

type UIContextType = {
  hideNavbar: boolean
  setHideNavbar: (v: boolean) => void
  theme: ThemeMode
  setTheme: (theme: ThemeMode) => void
  toggleTheme: () => void
  privacyMode: boolean
  setPrivacyMode: (v: boolean) => void
  togglePrivacyMode: () => void
}

const UIContext = createContext<UIContextType | undefined>(undefined)

export function UIProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [hideNavbar, setHideNavbar] = useState<boolean>(false)
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'light'
    return localStorage.getItem('app-theme') === 'dark' ? 'dark' : 'light'
  })
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem('ap_privacy_amounts') === '1'
  })

  useEffect(() => {
    const isAgenceRoute = (pathname || '').startsWith('/agence')
    const applyDark = theme === 'dark' && !isAgenceRoute
    document.documentElement.classList.toggle('dark', applyDark)
    document.documentElement.dataset.theme = applyDark ? 'dark' : 'light'
    try {
      localStorage.setItem('app-theme', theme)
    } catch {}
    window.dispatchEvent(new Event('theme-change'))
  }, [theme, pathname])

  useEffect(() => {
    document.documentElement.dataset.privacyAmounts = privacyMode ? '1' : '0'
    try {
      localStorage.setItem('ap_privacy_amounts', privacyMode ? '1' : '0')
    } catch {}
  }, [privacyMode])

  return (
    <UIContext.Provider
      value={{
        hideNavbar,
        setHideNavbar,
        theme,
        setTheme,
        toggleTheme: () => setTheme((current) => (current === 'light' ? 'dark' : 'light')),
        privacyMode,
        setPrivacyMode,
        togglePrivacyMode: () => setPrivacyMode((current) => !current),
      }}
    >
      {children}
    </UIContext.Provider>
  )
}

export function useUI() {
  const ctx = useContext(UIContext)
  if (!ctx) {
    return {
      hideNavbar: false,
      setHideNavbar: (_: boolean) => {},
      theme: 'light' as ThemeMode,
      setTheme: (_: ThemeMode) => {},
      toggleTheme: () => {},
      privacyMode: false,
      setPrivacyMode: (_: boolean) => {},
      togglePrivacyMode: () => {},
    }
  }
  return ctx
}
