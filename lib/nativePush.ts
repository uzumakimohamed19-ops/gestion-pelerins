'use client'

import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { supabase } from '@/lib/supabase'
import { getSelectedHajjCampagne } from '@/lib/pushClient'
import { nativeToast } from '@/lib/nativeFeedback'
import { hapticTap } from '@/lib/nativeHaptics'
import { isNativeFirebasePushConfigured } from '@/lib/nativeBridge'

const NATIVE_TOKEN_STORAGE_KEY = 'agencepro_native_push_token'
const REMOTE_API_ORIGIN = 'https://gestion-pelerins.vercel.app'

let listenersBound = false
const activeHandles: PluginListenerHandle[] = []

async function syncNativeTokenToBackend(tokenValue: string): Promise<void> {
  if (!tokenValue) return
  try {
    localStorage.setItem(NATIVE_TOKEN_STORAGE_KEY, tokenValue)
  } catch {}

  try {
    const { data } = await supabase.auth.getSession()
    const accessToken = data.session?.access_token
    if (!accessToken) return

    const platform = Capacitor.getPlatform() === 'ios' ? 'ios-native' : 'android-native'
    const prefix = platform === 'ios-native' ? 'apns://' : 'fcm://'
    const activeCampagne = await getSelectedHajjCampagne()
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Bamako'

    await fetch(`${REMOTE_API_ORIGIN}/api/push/subscribe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        endpoint: `${prefix}${tokenValue}`,
        p256dh: 'native',
        auth: 'native',
        platform,
        user_agent: `AgencePro-${platform}`,
        morning_enabled: true,
        evening_enabled: true,
        timezone,
        active_campagne: activeCampagne,
      }),
    }).catch(() => {})
  } catch {
    // Silencieux si hors-ligne
  }
}

/**
 * Initialise les notifications push natives (FCM Android / APNs iOS) sur Capacitor.
 * Dégrade silencieusement si google-services.json n'est pas encore configuré sur Android.
 */
export async function initNativePushNotifications(
  onNavigate?: (url: string) => void
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return

  // 🛡️ Anti-crash Android : si google-services.json n'est pas embarqué dans l'APK,
  // ne JAMAIS appeler PushNotifications.register() (sinon FirebaseMessaging lève une
  // IllegalStateException fatale sur le thread natif dès que la permission est accordée).
  if (Capacitor.getPlatform() === 'android' && !isNativeFirebasePushConfigured()) {
    return
  }

  try {
    let perm = await PushNotifications.checkPermissions()
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await PushNotifications.requestPermissions()
    }
    if (perm.receive !== 'granted') return

    if (!listenersBound) {
      listenersBound = true

      const h1 = await PushNotifications.addListener('registration', (token) => {
        void syncNativeTokenToBackend(token.value)
      })
      const h2 = await PushNotifications.addListener('registrationError', () => {
        // Attendu si google-services.json n'est pas encore présent dans android/app/
      })
      const h3 = await PushNotifications.addListener('pushNotificationReceived', (notification) => {
        hapticTap()
        const text = notification.title || notification.body
        if (text) {
          nativeToast(text, 'info')
        }
      })
      const h4 = await PushNotifications.addListener(
        'pushNotificationActionPerformed',
        (action) => {
          const targetUrl = action.notification?.data?.url
          if (typeof targetUrl === 'string' && targetUrl.startsWith('/') && onNavigate) {
            onNavigate(targetUrl)
          }
        }
      )

      activeHandles.push(h1, h2, h3, h4)
    }

    await PushNotifications.register()
  } catch {
    // Ne jamais bloquer le démarrage de l'application native
  }
}

export async function clearNativeDeliveredNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  if (Capacitor.getPlatform() === 'android' && !isNativeFirebasePushConfigured()) return
  try {
    await PushNotifications.removeAllDeliveredNotifications()
  } catch {
    // ignore
  }
}
