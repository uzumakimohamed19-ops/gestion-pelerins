'use client'

import { Capacitor } from '@capacitor/core'
import { supabase } from '@/lib/supabase'
import { getCurrentBrowserSubscription } from '@/lib/pushClient'

export type DirectorAlertKind = 'payment' | 'new_pelerin' | 'agence_operation'

export interface DirectorAlertPayload {
  id: string
  kind: DirectorAlertKind
  title: string
  body: string
  url: string
  actorName: string
  actorRole: string | null
  subjectName: string
  amountLabel?: string | null
  senderDeviceId: string
  createdAt: string
}

const DEVICE_ID_KEY = 'agencepro_device_uid'
const REMOTE_API_ORIGIN = 'https://gestion-pelerins.vercel.app'

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server'
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY)
    if (!id) {
      id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      localStorage.setItem(DEVICE_ID_KEY, id)
    }
    return id
  } catch {
    return 'unknown-device'
  }
}

export function formatRoleLabelFr(role?: string | null): string {
  const norm = (role || '').toLowerCase()
  if (norm === 'direction') return 'Direction'
  if (norm === 'intermediaire') return 'Superviseur'
  if (norm === 'agent') return 'Agent'
  return ''
}

export function formatActorSignature(name?: string | null, role?: string | null): string {
  const cleanName = (name || '').trim()
  const roleLabel = formatRoleLabelFr(role)
  if (cleanName && roleLabel) return `${cleanName} (${roleLabel})`
  if (cleanName) return cleanName
  if (roleLabel) return roleLabel
  return 'Équipe agence'
}

function getApiBase(): string {
  if (Capacitor.isNativePlatform()) return REMOTE_API_ORIGIN
  return ''
}

/**
 * Envoie une alerte instantanée à la Direction (PC & téléphone) via :
 * 1. Diffusion temps réel Supabase Realtime (< 250 ms sur PC, PWA et APK Capacitor)
 * 2. Web Push serveur haute priorité (/api/push/director-alert) même si le PC/téléphone est verrouillé.
 * Ne bloque jamais l'opération en cas de mode hors-ligne.
 */
export async function notifyDirectorActivity(params: {
  kind: DirectorAlertKind
  agenceId?: string | null
  subjectName: string
  amountLabel?: string | null
  detail?: string | null
  url: string
  actorName?: string | null
  actorRole?: string | null
}): Promise<void> {
  if (typeof window === 'undefined' || !navigator.onLine) return

  try {
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData.session?.access_token
    const userId = sessionData.session?.user?.id
    if (!accessToken || !userId) return

    const actorLabel = formatActorSignature(params.actorName, params.actorRole)
    const subjectClean = params.subjectName.trim() || 'Dossier'
    const amountClean = params.amountLabel?.trim() || ''

    let title = 'Activité agence'
    let body = ''

    if (params.kind === 'payment') {
      title = amountClean ? `Encaissement · ${amountClean}` : 'Nouvel encaissement'
      body = `${subjectClean}${params.detail ? ` (${params.detail})` : ''} · Saisi par ${actorLabel}`
    } else if (params.kind === 'new_pelerin') {
      title = 'Nouveau pèlerin ajouté'
      body = `${subjectClean}${amountClean ? ` · Acompte ${amountClean}` : ''} · Ajouté par ${actorLabel}`
    } else {
      title = amountClean ? `Encaissement Agence · ${amountClean}` : 'Nouvelle opération Agence'
      body = `${subjectClean}${params.detail ? ` (${params.detail})` : ''} · Par ${actorLabel}`
    }

    const payload: DirectorAlertPayload = {
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `al_${Date.now()}`,
      kind: params.kind,
      title,
      body,
      url: params.url,
      actorName: (params.actorName || '').trim() || 'Équipe',
      actorRole: params.actorRole || null,
      subjectName: subjectClean,
      amountLabel: amountClean || null,
      senderDeviceId: getOrCreateDeviceId(),
      createdAt: new Date().toISOString(),
    }

    // 1. Diffusion temps réel immédiate (PC + PWA + Capacitor APK) sur le canal du compte/agence
    const channelKey = params.agenceId
      ? `director-alerts-agence-${params.agenceId}`
      : `director-alerts-user-${userId}`

    const sendRealtime = async () => {
      try {
        const ch = supabase.channel(channelKey)
        await new Promise<void>((resolve) => {
          const timeout = window.setTimeout(() => resolve(), 2000)
          ch.subscribe((status) => {
            if (status === 'SUBSCRIBED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              window.clearTimeout(timeout)
              resolve()
            }
          })
        })
        await ch.send({
          type: 'broadcast',
          event: 'director_alert',
          payload,
        })
        window.setTimeout(() => {
          void supabase.removeChannel(ch)
        }, 1200)
      } catch {
        // Silencieux si Realtime indisponible
      }
    }

    // 2. Notification Push serveur (réveille les appareils de la Direction même navigateur fermé)
    const sendServerPush = async () => {
      try {
        const currentSub = await getCurrentBrowserSubscription().catch(() => null)
        await fetch(`${getApiBase()}/api/push/director-alert`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            kind: payload.kind,
            title: payload.title,
            body: payload.body,
            url: payload.url,
            tag: `dir-${payload.kind}-${Date.now().toString(36)}`,
            exclude_endpoint: currentSub?.endpoint ?? null,
          }),
        })
      } catch {
        // Silencieux hors-ligne
      }
    }

    void Promise.allSettled([sendRealtime(), sendServerPush()])
  } catch {
    // Ne jamais bloquer l'enregistrement métier
  }
}
