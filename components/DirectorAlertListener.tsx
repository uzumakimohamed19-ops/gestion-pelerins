'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BellRing, ChevronRight, UserPlus, Wallet, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useWorkProfile } from '@/lib/ProfileContext'
import {
  getOrCreateDeviceId,
  type DirectorAlertPayload,
} from '@/lib/directorAlerts'
import { hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { getHajjPreferences } from '@/lib/hajjPreferences'

function playSubtleChime() {
  if (typeof window === 'undefined') return
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.11)
    gain.gain.setValueAtTime(0.06, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.3)
    window.setTimeout(() => void ctx.close().catch(() => {}), 450)
  } catch {
    // Audio non autorisé avant interaction utilisateur
  }
}

/**
 * Écoute en temps réel (PC, PWA et Capacitor APK) tous les encaissements et
 * nouveaux ajouts pèlerins de l'agence pour notifier instantanément la Direction
 * avec le nom exact de la personne qui a saisi l'opération.
 */
export default function DirectorAlertListener() {
  const router = useRouter()
  const { isDirection, profile } = useWorkProfile()
  const [activeAlert, setActiveAlert] = useState<DirectorAlertPayload | null>(null)
  const dismissTimerRef = useRef<number | null>(null)
  const seenIdsRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    if (!isDirection || !profile) return

    let isMounted = true
    const myDeviceId = getOrCreateDeviceId()
    const channels: ReturnType<typeof supabase.channel>[] = []

    const handleIncomingAlert = (payload: DirectorAlertPayload) => {
      if (!isMounted || !payload?.id) return
      if (payload.senderDeviceId && payload.senderDeviceId === myDeviceId) return

      const prefs = getHajjPreferences()
      if (payload.kind === 'payment' && !prefs.directorAlertPayments) return
      if (payload.kind === 'new_pelerin' && !prefs.directorAlertPilgrims) return

      if (seenIdsRef.current.has(payload.id)) return
      seenIdsRef.current.add(payload.id)
      if (seenIdsRef.current.size > 50) {
        const first = seenIdsRef.current.values().next().value
        if (first) seenIdsRef.current.delete(first)
      }

      hapticSuccess()
      if (prefs.directorAlertSound) {
        playSubtleChime()
      }
      setActiveAlert(payload)

      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current)
      }
      dismissTimerRef.current = window.setTimeout(() => {
        setActiveAlert(null)
      }, 9000)

      // Si l'onglet PC/mobile est en arrière-plan, déclencher une notification système OS
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'hidden' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const n = new Notification(payload.title, {
            body: payload.body,
            icon: '/icon-192x192.png',
            tag: payload.id,
          })
          n.onclick = () => {
            window.focus()
            if (payload.url?.startsWith('/')) router.push(payload.url)
            n.close()
          }
        } catch {
          // ignore
        }
      }
    }

    const setupSubscriptions = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession()
        const userId = sessionData.session?.user?.id
        if (!userId || !isMounted) return

        const { data: userProf } = await supabase
          .from('profiles')
          .select('agence_id')
          .eq('id', userId)
          .maybeSingle()

        if (!isMounted) return

        const channelNames = new Set<string>([`director-alerts-user-${userId}`])
        if (userProf?.agence_id) {
          channelNames.add(`director-alerts-agence-${userProf.agence_id}`)
        }

        channelNames.forEach((chName) => {
          const ch = supabase
            .channel(chName)
            .on('broadcast', { event: 'director_alert' }, ({ payload }) => {
              handleIncomingAlert(payload as DirectorAlertPayload)
            })
            .subscribe()
          channels.push(ch)
        })
      } catch {
        // Silencieux si hors-ligne
      }
    }

    void setupSubscriptions()

    return () => {
      isMounted = false
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current)
      }
      channels.forEach((ch) => {
        void supabase.removeChannel(ch)
      })
    }
  }, [isDirection, profile, router])

  if (!activeAlert) return null

  const Icon =
    activeAlert.kind === 'new_pelerin'
      ? UserPlus
      : activeAlert.kind === 'payment' || activeAlert.kind === 'agence_operation'
        ? Wallet
        : BellRing

  return (
    <div
      className="fixed left-3 right-3 sm:left-auto sm:right-5 sm:w-[390px] z-[100010] animate-in fade-in slide-in-from-top-3 duration-200"
      style={{ top: 'max(0.75rem, calc(env(safe-area-inset-top) + 0.35rem))' }}
      role="status"
      aria-live="polite"
    >
      <div className="bg-slate-900 dark:bg-[#161920] text-white border border-white/12 dark:border-[#242935] rounded-2xl p-3.5 shadow-2xl flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
          <Icon size={18} />
        </div>

        <button
          type="button"
          onClick={() => {
            hapticTap()
            const target = activeAlert.url
            setActiveAlert(null)
            if (target?.startsWith('/')) router.push(target)
          }}
          className="flex-1 min-w-0 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
            <p className="text-xs font-black tracking-tight text-white truncate">
              {activeAlert.title}
            </p>
          </div>
          <p className="text-[11px] font-medium text-slate-300 mt-0.5 leading-snug line-clamp-2">
            {activeAlert.body}
          </p>
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-blue-400 mt-1.5">
            Ouvrir le dossier <ChevronRight size={11} />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            hapticTap()
            setActiveAlert(null)
          }}
          aria-label="Fermer la notification"
          className="w-7 h-7 rounded-full bg-white/10 text-slate-300 hover:text-white flex items-center justify-center shrink-0 active:scale-90 transition cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  )
}
