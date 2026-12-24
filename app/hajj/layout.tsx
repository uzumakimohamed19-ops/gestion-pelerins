'use client'

import '../globals.css'
import Navbar from '../../components/Navbar'
import DesktopCommandPalette from '@/components/hajj/DesktopCommandPalette'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { YearProvider } from '@/lib/YearContext'

function getRouteDepth(path: string | null): number {
  if (!path) return 1
  if (path.startsWith('/hajj/pelerin') || path.startsWith('/hajj/modifier-pelerin')) return 2
  if (path.startsWith('/hajj/admin/')) return 2
  return 1
}

export default function HajjLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const prevDepthRef = useRef<number>(getRouteDepth(pathname))
  const [routeAnimClass, setRouteAnimClass] = useState<string>('')

  useEffect(() => {
    const nextDepth = getRouteDepth(pathname)
    const prevDepth = prevDepthRef.current
    prevDepthRef.current = nextDepth

    if (nextDepth > prevDepth) {
      setRouteAnimClass('ap-route-push')
    } else if (nextDepth < prevDepth) {
      setRouteAnimClass('ap-route-pop')
    } else {
      setRouteAnimClass('')
    }
  }, [pathname])

  return (
    <YearProvider scope="hajj">
      <div className="min-h-screen antialiased flex flex-col w-full bg-slate-50">
      
        {/* 🛡️ INJECTION CSS NATIVE : Verrouillage overscroll & pull-to-refresh Android + Nettoyage PC */}
        <style dangerouslySetInnerHTML={{
          __html: `
            /* 🚫 Bloque le pull-to-refresh de Chrome Android et l'overscroll élastique iOS */
            html, body {
              overscroll-behavior-y: none !important;
            }

            @media (min-width: 1024px) {
              /* 1. On neutralise les limites de largeur des pages */
              .max-w-4xl, .max-w-5xl, .max-w-6xl, .max-w-7xl {
                max-width: 100% !important;
              }
              
              /* 2. Élimination de TOUT padding/margin haut qui pourrait venir du body ou du layout global */
              body, html {
                padding-top: 0px !important;
                margin-top: 0px !important;
              }

              /* 3. On force le contenu principal à coller tout en haut */
              .hajj-main-content {
                padding-top: 0px !important;
                margin-top: 0px !important;
              }
              
              /* 4. On s'assure que la div résiduelle de la Navbar est bien écrasée */
              nav + div, .hidden.lg\\:block.h-20 {
                height: 0px !important;
                display: none !important;
                margin: 0 !important;
                padding: 0 !important;
              }
            }
          `
        }} />

        {/* Ta Navbar existante */}
        <Navbar />
        <DesktopCommandPalette />
        
        {/* Sur mobile : padding-top s'adapte aux encoches + transitions directionnelles natives. 
            Sur PC : Le CSS injecté ci-dessus force tout à 0px. */}
        <main
          key={pathname}
          className={`flex-1 w-full flex flex-col relative hajj-main-content tauri-safe-area ${routeAnimClass}`}
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
          {children}
        </main>
        
      </div>
    </YearProvider>
  )
}