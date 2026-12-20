'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Lock } from 'lucide-react'

/**
 * Mode Confidentialité Bancaire (ultra-léger, zéro timer) :
 * Lorsque l'utilisateur passe en arrière-plan (sélecteur multitâche iOS/Android)
 * sur une page sensible (/hajj ou /agence), un voile dépoli masque instantanément
 * les montants financiers et données passeports dans l'aperçu du téléphone.
 */
export default function PrivacyBlurShield() {
  const pathname = usePathname()
  const [hidden, setHidden] = useState(false)

  const isSensitiveRoute = Boolean(
    pathname && (pathname.startsWith('/hajj') || pathname.startsWith('/agence'))
  )

  useEffect(() => {
    if (!isSensitiveRoute || typeof document === 'undefined') {
      setHidden(false)
      return
    }

    const onVisibility = () => {
      setHidden(document.visibilityState === 'hidden')
    }

    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      setHidden(false)
    }
  }, [isSensitiveRoute])

  if (!hidden) return null

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[999998] bg-white/95 backdrop-blur-2xl flex flex-col items-center justify-center gap-3 select-none"
    >
      <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-lg">
        <Lock size={24} />
      </div>
      <div className="text-center">
        <p className="text-sm font-black text-slate-900 tracking-tight uppercase">Agence Pro</p>
        <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
          Session protégée
        </p>
      </div>
    </div>
  )
}
