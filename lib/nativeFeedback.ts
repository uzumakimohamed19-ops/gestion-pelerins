'use client'

import { hapticError, hapticSuccess, hapticTap, hapticWarning } from '@/lib/nativeHaptics'

export type NativeToastType = 'success' | 'error' | 'info' | 'warning'

export interface NativeToastPayload {
  id: number
  message: string
  type: NativeToastType
  durationMs: number
}

export interface NativeConfirmOptions {
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
}

export interface NativeDialogRequest {
  id: number
  mode: 'confirm' | 'alert'
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger: boolean
  resolve: (result: boolean) => void
}

type FeedbackListeners = {
  onToast?: (payload: NativeToastPayload) => void
  onDialog?: (req: NativeDialogRequest) => void
}

const listeners: FeedbackListeners = {}
let seq = 1

export function bindNativeFeedbackListeners(handlers: FeedbackListeners): () => void {
  listeners.onToast = handlers.onToast
  listeners.onDialog = handlers.onDialog
  return () => {
    if (listeners.onToast === handlers.onToast) listeners.onToast = undefined
    if (listeners.onDialog === handlers.onDialog) listeners.onDialog = undefined
  }
}

/**
 * Affiche une pilule toast fluide en haut d'écran (hors des listes) + vibration intelligente.
 */
export function nativeToast(
  message: string,
  type: NativeToastType = 'info',
  durationMs = 2800
): void {
  if (type === 'success') hapticSuccess()
  else if (type === 'error') hapticError()
  else if (type === 'warning') hapticWarning()
  else hapticTap()

  if (listeners.onToast) {
    listeners.onToast({
      id: seq++,
      message,
      type,
      durationMs,
    })
  }
}

/**
 * Remplace window.alert() par une feuille native / pilule non bloquante.
 */
export function nativeAlert(message: string, title = 'Information'): Promise<void> {
  hapticWarning()
  if (!listeners.onDialog) {
    nativeToast(message, 'info', 3400)
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => {
    listeners.onDialog?.({
      id: seq++,
      mode: 'alert',
      title,
      message,
      confirmLabel: 'OK',
      cancelLabel: '',
      danger: false,
      resolve: () => resolve(),
    })
  })
}

/**
 * Remplace window.confirm() par une feuille basse native (mobile) / modale (PC)
 * avec retour haptique et fermeture propre via bouton Retour Android.
 */
export function nativeConfirm(options: string | NativeConfirmOptions): Promise<boolean> {
  const normalized: NativeConfirmOptions =
    typeof options === 'string' ? { message: options } : options

  hapticWarning()

  if (!listeners.onDialog) {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      return Promise.resolve(window.confirm(normalized.message))
    }
    return Promise.resolve(false)
  }

  return new Promise<boolean>((resolve) => {
    listeners.onDialog?.({
      id: seq++,
      mode: 'confirm',
      title: normalized.title || (normalized.danger ? 'Confirmation requise' : 'Confirmer l’action'),
      message: normalized.message,
      confirmLabel: normalized.confirmLabel || (normalized.danger ? 'Confirmer' : 'Valider'),
      cancelLabel: normalized.cancelLabel || 'Annuler',
      danger: Boolean(normalized.danger),
      resolve,
    })
  })
}
