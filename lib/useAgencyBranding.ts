'use client'

import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@powersync/react'
import { getUser, supabase } from '@/lib/supabase'
import { resolveAgencyLogoUrl, type AgencyPdfBranding } from '@/lib/pelerinListPdf'

interface LocalAgencyRow {
  id: string
  nom_agence?: string | null
  telephone_agence?: string | null
  adresse_agence?: string | null
  logo_base64?: string | null
}

/**
 * Charge le nom, le logo (SQLite PowerSync -> cache localStorage -> Storage)
 * et les coordonnées de l'agence courante pour les en-têtes PDF officiels.
 */
export function useAgencyBranding(fallbackName?: string): AgencyPdfBranding {
  const [userId, setUserId] = useState<string>('')
  const [remoteFallback, setRemoteFallback] = useState<LocalAgencyRow | null>(null)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const { data } = await getUser()
        const uid = data?.user?.id || ''
        if (!active || !uid) return
        setUserId(uid)

        // Fallback réseau léger si la ligne locale n'a pas encore synchronisé le logo
        const { data: prof } = await supabase
          .from('profiles')
          .select('agence_id, agences(id, nom_agence, telephone_agence, adresse_agence, logo_base64)')
          .eq('id', uid)
          .maybeSingle()

        if (!active || !prof) return
        const agRaw = Array.isArray((prof as any).agences)
          ? (prof as any).agences[0]
          : (prof as any).agences
        if (agRaw) {
          setRemoteFallback({
            id: agRaw.id || (prof as any).agence_id,
            nom_agence: agRaw.nom_agence,
            telephone_agence: agRaw.telephone_agence,
            adresse_agence: agRaw.adresse_agence,
            logo_base64: agRaw.logo_base64,
          })
        }
      } catch {}
    })()
    return () => {
      active = false
    }
  }, [])

  const { data: localRows } = useQuery<LocalAgencyRow>(
    `SELECT a.id, a.nom_agence, a.telephone_agence, a.adresse_agence, a.logo_base64
     FROM profiles p
     JOIN agences a ON p.agence_id = a.id
     WHERE p.id = ?
     LIMIT 1`,
    [userId]
  )

  return useMemo<AgencyPdfBranding>(() => {
    const row = localRows?.[0] || remoteFallback
    const id = row?.id || null
    const nom = (row?.nom_agence || fallbackName || 'AGENCE DE VOYAGE').trim()
    const logo = resolveAgencyLogoUrl(id, row?.logo_base64 || remoteFallback?.logo_base64 || null)
    return {
      id,
      nom_agence: nom,
      logo_url: logo,
      telephone_agence: row?.telephone_agence || remoteFallback?.telephone_agence || null,
      adresse_agence: row?.adresse_agence || remoteFallback?.adresse_agence || null,
    }
  }, [localRows, remoteFallback, fallbackName])
}
