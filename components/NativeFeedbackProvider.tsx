'use client'

import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react'
import {
  bindNativeFeedbackListeners,
  type NativeDialogRequest,
  type NativeToastPayload,
} from '@/lib/nativeFeedback'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { NativeSheetGrabber, useNativeSheetSwipe } from '@/components/ui/NativeBottomSheet'

export default function NativeFeedbackProvider() {
  const [mounted, setMounted] = useState(false)
  const [toast, setToast] = useState<NativeToastPayload | null>(null)
  const [dialog, setDialog] = useState<NativeDialogRequest | null>(null)
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dialogQueueRef = useRef<NativeDialogRequest[]>([])

  useEffect(() => {
    setMounted(true)
    const unbind = bindNativeFeedbackListeners({
      onToast: (payload) => {
        setToast(payload)
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
        toastTimerRef.current = setTimeout(() => {
          setToast((prev) => (prev?.id === payload.id ? null : prev))
        }, payload.durationMs)
      },
      onDialog: (req) => {
        setDialog((current) => {
          if (!current) return req
          dialogQueueRef.current.push(req)
          return current
        })
      },
    })

    return () => {
      unbind()
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const closeDialog = (accepted: boolean) => {
    if (!dialog) return
    if (accepted) hapticImpact('light')
    else hapticTap()

    const current = dialog
    const next = dialogQueueRef.current.shift() || null
    setDialog(next)
    current.resolve(accepted)
  }

  useRegisterBackOverlay(Boolean(dialog), () => closeDialog(false))
  useLockBodyScroll(Boolean(dialog))
  const { sheetRef, backdropRef, grabberRef, closeWithAnimation, swipeHandlers } =
    useNativeSheetSwipe({
      open: Boolean(dialog),
      onClose: () => closeDialog(false),
    })

  if (!mounted || typeof document === 'undefined') return null

  return createPortal(
    <>
      {/* Pilule toast globale : centrée en haut sur mobile, discrète en bas à droite sur PC */}
      {toast && (
        <div
          className="fixed inset-x-0 md:inset-x-auto md:right-6 md:bottom-6 z-[100001] pointer-events-none flex justify-center md:justify-end px-4 md:px-0 top-[max(0.85rem,calc(env(safe-area-inset-top)+0.5rem))] md:top-auto"
        >
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-auto inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-full shadow-2xl border backdrop-blur-md text-xs sm:text-sm font-bold animate-in fade-in slide-in-from-top-3 duration-200 max-w-full sm:max-w-md ${
              toast.type === 'success'
                ? 'bg-emerald-600/95 text-white border-emerald-400/40'
                : toast.type === 'error'
                  ? 'bg-rose-600/95 text-white border-rose-400/40'
                  : toast.type === 'warning'
                    ? 'bg-amber-500/95 text-slate-950 border-amber-300/50'
                    : 'bg-slate-900/95 text-white border-slate-700/70'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            {toast.type === 'error' && <XCircle className="w-4 h-4 shrink-0" />}
            {toast.type === 'warning' && <AlertTriangle className="w-4 h-4 shrink-0" />}
            {toast.type === 'info' && <Info className="w-4 h-4 shrink-0 text-sky-400" />}
            <span className="truncate leading-snug">{toast.message}</span>
          </div>
        </div>
      )}

      {/* Feuille basse native (mobile) / Modale (PC) remplaçant alert() et confirm() */}
      {dialog && (
        <div className="fixed inset-0 z-[100000] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            ref={backdropRef}
            onClick={closeWithAnimation}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-150"
          />
          <div
            ref={sheetRef}
            {...swipeHandlers}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full sm:max-w-md bg-white dark:bg-[#161920] rounded-t-[2rem] sm:rounded-3xl shadow-2xl dark:shadow-none border border-slate-200/80 dark:border-[#242935] px-5 pt-1 sm:pt-5 animate-in slide-in-from-bottom duration-200"
            style={{
              paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
              willChange: 'transform',
            }}
          >
            {/* Poignée visuelle mobile réactive */}
            <NativeSheetGrabber grabberRef={grabberRef} className="sm:hidden mb-2" />

            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  dialog.danger
                    ? 'bg-rose-100 text-rose-600 dark:!bg-[#1E222B] dark:!text-[#F1F5F9] dark:border dark:border-[#2A303E]'
                    : 'bg-blue-100 text-blue-600 dark:!bg-[#2563EB]/15 dark:!text-[#60A5FA]'
                }`}
              >
                {dialog.danger ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <Info className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">
                  {dialog.title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                  {dialog.message}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              {dialog.mode === 'confirm' && (
                <button
                  type="button"
                  onClick={() => closeDialog(false)}
                  className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98] transition cursor-pointer"
                >
                  {dialog.cancelLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => closeDialog(true)}
                className={`w-full sm:w-auto px-5 py-3 sm:py-2.5 rounded-2xl font-black text-sm text-white shadow-md active:scale-[0.98] transition cursor-pointer ${
                  dialog.danger
                    ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/25'
                    : 'bg-[#2B3A67] hover:bg-[#222f55] shadow-slate-500/25'
                }`}
              >
                {dialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </>,
    document.body
  )
}
