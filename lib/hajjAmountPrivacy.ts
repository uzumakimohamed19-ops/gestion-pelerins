'use client'

import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'agencepro_hajj_amounts_visible'
const PRIVACY_EVENT = 'agencepro:hajj-amount-privacy-changed'

/**
 * Par défaut (façon application bancaire), les montants sont MASQUÉS (`false`).
 * Une fois masqué ou déverrouillé par PIN, l'état reste mémorisé dans localStorage
 * jusqu'à ce que l'utilisateur le change explicitement.
 */
export function getHajjAmountsVisible(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setHajjAmountsVisible(visible: boolean): boolean {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, visible ? '1' : '0')
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent(PRIVACY_EVENT, { detail: { visible } }))
    } catch {}
  }
  return visible
}

export function useHajjAmountPrivacy() {
  // Défaut strictement masqué (SSR & premier rendu) pour zéro flash de montants sensibles
  const [amountsVisible, setAmountsVisibleState] = useState<boolean>(false)

  useEffect(() => {
    setAmountsVisibleState(getHajjAmountsVisible())

    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ visible?: boolean }>).detail
      setAmountsVisibleState(
        typeof detail?.visible === 'boolean' ? detail.visible : getHajjAmountsVisible()
      )
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setAmountsVisibleState(getHajjAmountsVisible())
      }
    }

    window.addEventListener(PRIVACY_EVENT, onChanged)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(PRIVACY_EVENT, onChanged)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const revealAmounts = useCallback(() => {
    setHajjAmountsVisible(true)
    setAmountsVisibleState(true)
  }, [])

  const hideAmounts = useCallback(() => {
    setHajjAmountsVisible(false)
    setAmountsVisibleState(false)
  }, [])

  return {
    amountsVisible,
    revealAmounts,
    hideAmounts,
  }
}
