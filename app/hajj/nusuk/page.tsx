'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Page Plateforme MDH / Nusuk temporairement masquée sur toutes les versions
 * (mobile et PC) en attente d'une refonte complète dédiée.
 */
export default function HiddenNusukPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/hajj/dashboard')
  }, [router])

  return null
}
