import { NextRequest, NextResponse } from 'next/server'
import {
  getAuthenticatedUserFromRequest,
  getSupabaseAdminClient,
  isVapidConfigured,
  sendWebPushNotification,
} from '@/lib/pushServer'

const ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'https://gestion-pelerins.vercel.app',
])

function buildCorsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    Vary: 'Origin',
  }
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(request.headers.get('origin')),
  })
}

/**
 * Envoie une notification Push Web haute priorité aux appareils de la Direction
 * (PC & mobile PWA) lorsqu'un encaissement ou un nouvel ajout pèlerin est effectué.
 */
export async function POST(request: NextRequest) {
  const corsHeaders = buildCorsHeaders(request.headers.get('origin'))
  try {
    const auth = await getAuthenticatedUserFromRequest(request.headers.get('authorization'))
    if (!auth) {
      return NextResponse.json({ error: 'Non authentifié.' }, { status: 401, headers: corsHeaders })
    }

    if (!isVapidConfigured()) {
      return NextResponse.json({ sent: 0, skipped: 'vapid_not_configured' }, { headers: corsHeaders })
    }

    const body = await request.json().catch(() => ({}))
    const title = String(body?.title || '').trim().slice(0, 120)
    const message = String(body?.body || '').trim().slice(0, 260)
    const url = String(body?.url || '/hajj/dashboard').trim()
    const tag = String(body?.tag || `dir-${Date.now()}`).slice(0, 32)
    const excludeEndpoint = body?.exclude_endpoint ? String(body.exclude_endpoint).trim() : null

    if (!title || !message) {
      return NextResponse.json({ error: 'Titre et message requis.' }, { status: 400, headers: corsHeaders })
    }

    const adminClient = getSupabaseAdminClient()

    const { data: profile } = await adminClient
      .from('profiles')
      .select('agence_id')
      .eq('id', auth.userId)
      .maybeSingle()

    const agenceId = profile?.agence_id ?? null

    let query = adminClient
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth, user_agent, platform')
      .eq('enabled', true)

    if (agenceId) {
      query = query.eq('agence_id', agenceId)
    } else {
      query = query.eq('user_id', auth.userId)
    }

    const { data: subs, error: subsErr } = await query
    if (subsErr || !subs || subs.length === 0) {
      return NextResponse.json({ sent: 0 }, { headers: corsHeaders })
    }

    // Ne garder que les vrais abonnements Web Push (exclure fcm:// / apns:// non-WebPush)
    const webSubs = subs.filter(
      (s) =>
        s.endpoint &&
        s.endpoint.startsWith('http') &&
        s.p256dh &&
        s.p256dh !== 'native' &&
        s.auth &&
        s.auth !== 'native' &&
        (!excludeEndpoint || s.endpoint !== excludeEndpoint)
    )

    if (webSubs.length === 0) {
      return NextResponse.json({ sent: 0 }, { headers: corsHeaders })
    }

    // Cibler en priorité les appareils explicitement tagués Direction (`[role:direction]`).
    // Si aucun appareil n'est encore tagué, exclure ceux tagués Agent/Intermédiaire.
    const directionTagged = webSubs.filter((s) =>
      String(s.user_agent || '').toLowerCase().includes('[role:direction]')
    )
    const targets =
      directionTagged.length > 0
        ? directionTagged
        : webSubs.filter(
            (s) =>
              !String(s.user_agent || '').toLowerCase().includes('[role:agent]') &&
              !String(s.user_agent || '').toLowerCase().includes('[role:intermediaire]')
          )

    let sent = 0
    const expiredIds: string[] = []

    await Promise.all(
      targets.map(async (sub) => {
        const res = await sendWebPushNotification(
          { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
          {
            title,
            body: message,
            url: url.startsWith('/') ? url : '/hajj/dashboard',
            tag,
            category: 'encaissement_jour',
          },
          { urgency: 'high', ttlSeconds: 60 * 60 * 12, requireInteraction: false }
        )
        if (res.ok) {
          sent += 1
        } else if (res.expired) {
          expiredIds.push(sub.id)
        }
      })
    )

    if (expiredIds.length > 0) {
      await adminClient.from('push_subscriptions').delete().in('id', expiredIds)
    }

    return NextResponse.json({ sent, totalTargets: targets.length }, { headers: corsHeaders })
  } catch (err: any) {
    console.error('[push/director-alert POST]', err)
    return NextResponse.json(
      { error: err?.message || 'Erreur serveur.' },
      { status: 500, headers: corsHeaders }
    )
  }
}
