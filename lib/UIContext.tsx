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
}

const UIContext = createContext<UIContextType | undefined>(undefined)

export function UIProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [hideNavbar, setHideNavbar] = useState<boolean>(false)
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'light'
    return localStorage.getItem('app-theme') === 'dark' ? 'dark' : 'light'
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

  return (
    <UIContext.Provider
      value={{
        hideNavbar,
        setHideNavbar,
        theme,
        setTheme,
        toggleTheme: () => setTheme((current) => (current === 'light' ? 'dark' : 'light')),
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
    }
  }
  return ctx
}
