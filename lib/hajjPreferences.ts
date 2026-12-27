'use client'

import { useCallback, useEffect, useState } from 'react'
import type { HajjCurrency } from '@/lib/hajjCurrency'

export type AutoLockMinutes = 0 | 5 | 15 | 30
export type PassportAlertMonths = 3 | 6 | 9 | 12

export interface HajjPreferences {
  // Sécurité & confidentialité
  autoLockMinutes: AutoLockMinutes
  privacyBlurEnabled: boolean
  // Apparence & confort
  splashAnimationEnabled: boolean
  hapticsEnabled: boolean
  amountKeypadEnabled: boolean
  keepScreenAwake: boolean
  // Métier Hajj & Comptabilité (Direction)
  defaultCurrency: HajjCurrency
  defaultPackagePrice: number
  receiptPrefix: string
  passportExpiryAlertMonths: PassportAlertMonths
  whatsappTemplate: string
  // Alertes Direction temps réel
  directorAlertPayments: boolean
  directorAlertPilgrims: boolean
  directorAlertSound: boolean
}

export const DEFAULT_HAJJ_PREFERENCES: HajjPreferences = {
  autoLockMinutes: 15,
  privacyBlurEnabled: true,
  splashAnimationEnabled: true,
  hapticsEnabled: true,
  amountKeypadEnabled: true,
  keepScreenAwake: false,
  defaultCurrency: 'FCFA',
  defaultPackagePrice: 0,
  receiptPrefix: 'REC',
  passportExpiryAlertMonths: 6,
  whatsappTemplate:
    'Salam alaykoum {nom}, voici le point de votre dossier Hajj auprès de {agence}. Payé : {paye} — Reste à payer : {reste}.',
  directorAlertPayments: true,
  directorAlertPilgrims: true,
  directorAlertSound: true,
}

const STORAGE_KEY = 'agencepro_hajj_prefs_v1'
export const HAJJ_PREFS_EVENT = 'agencepro:hajj-prefs-changed'

export function getHajjPreferences(): HajjPreferences {
  if (typeof window === 'undefined') return DEFAULT_HAJJ_PREFERENCES
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_HAJJ_PREFERENCES
    const parsed = JSON.parse(raw) as Partial<HajjPreferences>
    return {
      ...DEFAULT_HAJJ_PREFERENCES,
      ...parsed,
    }
  } catch {
    return DEFAULT_HAJJ_PREFERENCES
  }
}

export function updateHajjPreferences(patch: Partial<HajjPreferences>): HajjPreferences {
  const next: HajjPreferences = {
    ...getHajjPreferences(),
    ...patch,
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent(HAJJ_PREFS_EVENT, { detail: next }))
    } catch {}
  }
  return next
}

export function resetHajjPreferences(): HajjPreferences {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {}
    try {
      window.dispatchEvent(
        new CustomEvent(HAJJ_PREFS_EVENT, { detail: DEFAULT_HAJJ_PREFERENCES })
      )
    } catch {}
  }
  return DEFAULT_HAJJ_PREFERENCES
}

export function getAutoLockTimeoutMs(): number {
  const mins = getHajjPreferences().autoLockMinutes
  if (!mins || mins <= 0) return 0
  return mins * 60 * 1000
}

export function useHajjPreferences() {
  const [prefs, setPrefs] = useState<HajjPreferences>(DEFAULT_HAJJ_PREFERENCES)

  useEffect(() => {
    setPrefs(getHajjPreferences())

    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<HajjPreferences>).detail
      setPrefs(detail ? { ...DEFAULT_HAJJ_PREFERENCES, ...detail } : getHajjPreferences())
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setPrefs(getHajjPreferences())
      }
    }

    window.addEventListener(HAJJ_PREFS_EVENT, onChanged)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(HAJJ_PREFS_EVENT, onChanged)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const update = useCallback((patch: Partial<HajjPreferences>) => {
    const next = updateHajjPreferences(patch)
    setPrefs(next)
    return next
  }, [])

  const reset = useCallback(() => {
    const next = resetHajjPreferences()
    setPrefs(next)
    return next
  }, [])

  return { prefs, update, reset }
}
