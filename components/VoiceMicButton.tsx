'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { hapticError, hapticImpact, hapticSuccess } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'

interface VoiceMicButtonProps {
  onTranscript: (text: string) => void
  className?: string
  size?: number
  ariaLabel?: string
}

type SpeechRecognitionCtor = new () => {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((ev: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition || w.webkitSpeechRecognition || null
}

/**
 * Bouton de dictée vocale 1-main (fr-FR) basé sur l'API Web Speech native.
 * Se masque silencieusement si le navigateur ne la supporte pas (zéro poids réseau).
 */
export default function VoiceMicButton({
  onTranscript,
  className = '',
  size = 15,
  ariaLabel = 'Dictée vocale',
}: VoiceMicButtonProps) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null)
  const onTranscriptRef = useRef(onTranscript)
  onTranscriptRef.current = onTranscript

  useEffect(() => {
    setSupported(Boolean(getSpeechRecognitionCtor()))
    return () => {
      try {
        recognitionRef.current?.stop()
      } catch {}
    }
  }, [])

  if (!supported) return null

  const toggle = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop()
      } catch {}
      setListening(false)
      return
    }

    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) return

    try {
      const rec = new Ctor()
      rec.lang = 'fr-FR'
      rec.interimResults = false
      rec.continuous = false
      rec.maxAlternatives = 1

      rec.onresult = (ev) => {
        const result = ev.results?.[0]?.[0]?.transcript?.trim()
        if (result) {
          hapticSuccess()
          onTranscriptRef.current(result)
        }
      }
      rec.onerror = (ev) => {
        setListening(false)
        if (ev?.error === 'not-allowed') {
          hapticError()
          nativeToast('Autorisez le micro pour utiliser la dictée vocale', 'warning')
        }
      }
      rec.onend = () => {
        setListening(false)
      }

      recognitionRef.current = rec
      hapticImpact('light')
      setListening(true)
      rec.start()
    } catch {
      setListening(false)
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={listening ? 'Arrêter la dictée' : ariaLabel}
      title={listening ? 'Écoute en cours…' : ariaLabel}
      className={`inline-flex items-center justify-center transition active:scale-90 cursor-pointer ${
        listening
          ? 'bg-rose-600 text-white animate-pulse shadow-sm'
          : 'bg-slate-200/80 text-slate-600 hover:bg-slate-300/80'
      } ${className}`}
    >
      {listening ? <MicOff size={size} /> : <Mic size={size} />}
    </button>
  )
}
