'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Check, Delete, X } from 'lucide-react'
import { hapticImpact, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { getHajjPreferences } from '@/lib/hajjPreferences'

const EXCLUDED_ROUTES = new Set(['/login', '/profile-selection'])

const EXCLUSION_KEYWORDS = [
  'pin',
  'code',
  'otp',
  'mot de passe',
  'password',
  'tél',
  'tel',
  'phone',
  'whatsapp',
  'passeport',
  'passport',
  'chambre',
  'capacit',
  'lit',
  'étage',
  'etage',
  'age',
  'âge',
  'année',
  'annee',
  'campagne',
  'numéro',
  'numero',
  'n°',
  'pourcent',
  '%',
  'taux',
  'quantit',
  'nombre',
  'effectif',
  'quota',
  'jour',
  'mois',
]

const AMOUNT_KEYWORDS = [
  'montant',
  'prix',
  'acompte',
  'versement',
  'plafond',
  'solde',
  'forfait',
  'frais',
  'dépense',
  'depense',
  'recette',
  'virement',
  'encaisse',
  'encaissé',
  'payer',
  'payé',
  'paye',
  'reste',
  'tarif',
  'billet',
  'commission',
  'bénéfice',
  'benefice',
  'capital',
  'caisse',
  'somme',
  'total',
  'coût',
  'cout',
  'budget',
  'salaire',
  'loyer',
  'fcfa',
  'cfa',
  'eur',
  'usd',
  '€',
  '$',
]

type DetectedCurrency = 'FCFA' | 'EUR' | 'USD'

interface ActiveAmountTarget {
  input: HTMLInputElement
  label: string
  currency: DetectedCurrency
  allowDecimal: boolean
  hadReadOnly: boolean
  prevInputMode: string | null
}

function getContextLabel(input: HTMLInputElement): { label: string; contextText: string } {
  const parts: string[] = []
  let bestLabel = ''

  if (input.getAttribute('aria-label')) {
    bestLabel = input.getAttribute('aria-label') || ''
    parts.push(bestLabel)
  }

  if (input.id) {
    try {
      const explicitLabel = document.querySelector<HTMLLabelElement>(
        `label[for="${CSS.escape(input.id)}"]`
      )
      if (explicitLabel?.textContent?.trim()) {
        bestLabel = bestLabel || explicitLabel.textContent.trim()
        parts.push(explicitLabel.textContent.trim())
      }
    } catch {}
  }

  const wrappingLabel = input.closest('label')
  if (wrappingLabel?.textContent?.trim()) {
    const clean = wrappingLabel.textContent.trim().slice(0, 60)
    bestLabel = bestLabel || clean
    parts.push(clean)
  }

  const parent = input.parentElement
  if (parent) {
    const siblingLabel = parent.querySelector('label, p')
    if (siblingLabel && siblingLabel !== input && siblingLabel.textContent?.trim()) {
      const txt = siblingLabel.textContent.trim().slice(0, 60)
      if (!bestLabel) bestLabel = txt
      parts.push(txt)
    }
    const parentText = (parent.textContent || '').trim().slice(0, 120)
    if (parentText) parts.push(parentText)

    const grandParent = parent.parentElement
    if (grandParent) {
      const gpLabel = grandParent.querySelector(':scope > label, :scope > p, :scope > span')
      if (gpLabel?.textContent?.trim()) {
        const txt = gpLabel.textContent.trim().slice(0, 60)
        if (!bestLabel) bestLabel = txt
        parts.push(txt)
      }
    }
  }

  if (input.placeholder) parts.push(input.placeholder)
  if (input.name) parts.push(input.name)
  if (input.id) parts.push(input.id)

  const cleanLabel = (bestLabel || input.placeholder || 'Montant')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32)

  return {
    label: cleanLabel || 'Montant',
    contextText: parts.join(' ').toLowerCase(),
  }
}

function detectCurrency(contextText: string): DetectedCurrency {
  if (contextText.includes('eur') || contextText.includes('€')) return 'EUR'
  if (contextText.includes('usd') || contextText.includes('$')) return 'USD'
  return 'FCFA'
}

function isAmountInput(input: HTMLInputElement): ActiveAmountTarget | null {
  if (input.disabled || input.type === 'hidden') return null
  const opt = input.getAttribute('data-amount-keypad')
  if (opt === 'false') return null

  const type = (input.type || 'text').toLowerCase()
  if (
    [
      'password',
      'email',
      'tel',
      'search',
      'date',
      'datetime-local',
      'time',
      'month',
      'week',
      'color',
      'file',
      'checkbox',
      'radio',
      'range',
    ].includes(type)
  ) {
    return null
  }

  const inputMode = (input.getAttribute('inputmode') || '').toLowerCase()
  const isNumericLike = type === 'number' || inputMode === 'numeric' || inputMode === 'decimal'
  if (!isNumericLike && opt !== 'true') return null

  if (opt !== 'true' && input.maxLength > 0 && input.maxLength <= 6) {
    return null
  }

  const { label, contextText } = getContextLabel(input)
  const ownMeta = `${input.name || ''} ${input.id || ''} ${input.placeholder || ''} ${input.getAttribute('aria-label') || ''}`.toLowerCase()

  if (opt !== 'true') {
    for (const bad of EXCLUSION_KEYWORDS) {
      if (ownMeta.includes(bad)) return null
    }
    const labelLower = label.toLowerCase()
    for (const bad of EXCLUSION_KEYWORDS) {
      if (labelLower.includes(bad)) return null
    }
  }

  const placeholderClean = (input.placeholder || '').trim()
  const looksLikeAmount =
    opt === 'true' ||
    AMOUNT_KEYWORDS.some((kw) => contextText.includes(kw)) ||
    placeholderClean === '0' ||
    placeholderClean === '0 F' ||
    placeholderClean === '0 FCFA' ||
    /^[0-9\s.,]+(\s*(f|fcfa|cfa|€|\$))?$/i.test(placeholderClean)

  if (!looksLikeAmount) return null

  const currency = detectCurrency(contextText)
  const allowDecimal =
    inputMode === 'decimal' ||
    (type === 'number' && input.step !== '' && input.step !== '1' && input.step !== 'any') ||
    currency === 'EUR' ||
    currency === 'USD'

  return {
    input,
    label,
    currency,
    allowDecimal,
    hadReadOnly: input.readOnly,
    prevInputMode: input.getAttribute('inputmode'),
  }
}

function extractRawNumber(val: string, allowDecimal: boolean): string {
  if (!val) return ''
  const normalized = val.replace(/,/g, '.')
  if (!allowDecimal) {
    return normalized.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
  }
  const cleaned = normalized.replace(/[^0-9.]/g, '')
  const firstDot = cleaned.indexOf('.')
  if (firstDot === -1) return cleaned.replace(/^0+(?=\d)/, '')
  const intPart = cleaned.slice(0, firstDot).replace(/^0+(?=\d)/, '') || '0'
  const decPart = cleaned.slice(firstDot + 1).replace(/\./g, '').slice(0, 2)
  return `${intPart}.${decPart}`
}

function formatDisplayNumber(raw: string): string {
  if (!raw) return '0'
  const [intPart, decPart] = raw.split('.')
  const formattedInt = (intPart || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return decPart !== undefined ? `${formattedInt},${decPart}` : formattedInt
}

function setReactInputValue(input: HTMLInputElement, nextRaw: string) {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  )?.set
  if (nativeSetter) {
    nativeSetter.call(input, nextRaw)
  } else {
    input.value = nextRaw
  }
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

/**
 * Clavier numérique bancaire compact & ultra-réactif (frappe onPointerDown 0 ms)
 * propre à Agence Pro pour tous les champs montants sur mobile.
 */
export default function NativeAmountKeypad() {
  const pathname = usePathname()
  const [active, setActive] = useState<ActiveAmountTarget | null>(null)
  const [rawValue, setRawValue] = useState<string>('')
  const activeRef = useRef<ActiveAmountTarget | null>(null)
  const rawValueRef = useRef<string>('')
  const keypadRootRef = useRef<HTMLDivElement | null>(null)
  const backspaceTimerRef = useRef<number | null>(null)

  const restoreTargetInput = useCallback((target: ActiveAmountTarget | null) => {
    if (!target) return
    try {
      target.input.readOnly = target.hadReadOnly
      if (target.prevInputMode !== null) {
        target.input.setAttribute('inputmode', target.prevInputMode)
      } else {
        target.input.removeAttribute('inputmode')
      }
      target.input.removeAttribute('data-ap-keypad-active')
    } catch {}
  }, [])

  const clearBodySpacer = useCallback(() => {
    document.documentElement.removeAttribute('data-keyboard-open')
    document.body.style.removeProperty('padding-bottom')
  }, [])

  const closeKeypad = useCallback(
    (confirm = false) => {
      const current = activeRef.current
      if (!current) return
      if (backspaceTimerRef.current !== null) {
        window.clearTimeout(backspaceTimerRef.current)
        backspaceTimerRef.current = null
      }
      if (confirm) {
        hapticSuccess()
      } else {
        hapticTap()
      }
      restoreTargetInput(current)
      try {
        current.input.blur()
      } catch {}
      activeRef.current = null
      rawValueRef.current = ''
      setActive(null)
      clearBodySpacer()
    },
    [clearBodySpacer, restoreTargetInput]
  )

  useRegisterBackOverlay(Boolean(active), () => closeKeypad(false))

  // Fermer proprement lors d'un changement de page
  useEffect(() => {
    if (activeRef.current) {
      restoreTargetInput(activeRef.current)
      activeRef.current = null
      rawValueRef.current = ''
      setActive(null)
      clearBodySpacer()
    }
  }, [clearBodySpacer, pathname, restoreTargetInput])

  // Interception globale sur mobile (< 1024 px)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/'
    if (EXCLUDED_ROUTES.has(cleanPath)) return

    const openForInput = (input: HTMLInputElement, e?: Event) => {
      if (window.innerWidth >= 1024) return
      if (!getHajjPreferences().amountKeypadEnabled) return
      const detected = isAmountInput(input)
      if (!detected) return

      if (e) e.preventDefault()

      if (activeRef.current && activeRef.current.input !== input) {
        restoreTargetInput(activeRef.current)
      }

      input.readOnly = true
      input.setAttribute('inputmode', 'none')
      input.setAttribute('data-ap-keypad-active', '1')
      try {
        input.blur()
      } catch {}

      const initialRaw = extractRawNumber(input.value, detected.allowDecimal)
      activeRef.current = detected
      rawValueRef.current = initialRaw
      setActive(detected)
      setRawValue(initialRaw)
      document.documentElement.setAttribute('data-keyboard-open', '1')
      document.body.style.paddingBottom = '290px'
      hapticTap()

      // Remonter le champ confortablement dans la moitié supérieure de l'écran
      window.setTimeout(() => {
        try {
          const rect = input.getBoundingClientRect()
          const keypadTop = window.innerHeight - 285
          if (rect.bottom > keypadTop - 16 || rect.top < 72) {
            input.scrollIntoView({ behavior: 'smooth', block: 'center' })
          }
        } catch {}
      }, 60)
    }

    const onPointerDown = (e: PointerEvent) => {
      if (window.innerWidth >= 1024) return
      const target = e.target as HTMLElement | null
      if (!target) return
      if (keypadRootRef.current?.contains(target)) return

      const input = target.closest('input') as HTMLInputElement | null
      if (input && isAmountInput(input)) {
        openForInput(input, e)
        return
      }

      // Tap en dehors du clavier et du champ actif -> fermeture douce
      if (activeRef.current && target !== activeRef.current.input) {
        closeKeypad(false)
      }
    }

    const onFocusIn = (e: FocusEvent) => {
      if (window.innerWidth >= 1024) return
      const target = e.target as HTMLElement | null
      if (!target || !(target instanceof HTMLInputElement)) return
      if (target.getAttribute('data-ap-keypad-active') === '1') {
        target.blur()
        return
      }
      if (isAmountInput(target)) {
        openForInput(target)
      }
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('focusin', onFocusIn, true)

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('focusin', onFocusIn, true)
    }
  }, [closeKeypad, pathname, restoreTargetInput])

  const applyRawValue = useCallback((nextRaw: string) => {
    const current = activeRef.current
    if (!current) return
    const [intPart] = nextRaw.split('.')
    if (intPart && intPart.length > 12) return

    rawValueRef.current = nextRaw
    setRawValue(nextRaw)
    setReactInputValue(current.input, nextRaw)
  }, [])

  const pressDigit = (d: string) => {
    const current = activeRef.current
    if (!current) return
    const cur = rawValueRef.current
    hapticTap()

    if (d === '.') {
      if (!current.allowDecimal || cur.includes('.')) return
      applyRawValue(cur ? `${cur}.` : '0.')
      return
    }

    if (d === '000') {
      if (!cur || cur === '0' || cur.includes('.')) return
      applyRawValue(`${cur}000`)
      return
    }

    if (cur.includes('.')) {
      const [, dec] = cur.split('.')
      if (dec && dec.length >= 2) return
      applyRawValue(`${cur}${d}`)
      return
    }

    if (!cur || cur === '0') {
      applyRawValue(d === '0' ? '0' : d)
    } else {
      applyRawValue(`${cur}${d}`)
    }
  }

  const pressQuickAdd = (delta: number) => {
    const current = activeRef.current
    if (!current) return
    hapticImpact('light')
    const base = parseFloat(rawValueRef.current || '0') || 0
    const sum = base + delta
    const nextRaw =
      current.allowDecimal && !Number.isInteger(sum)
        ? sum.toFixed(2)
        : String(Math.round(sum))
    applyRawValue(nextRaw)
  }

  const pressBackspace = () => {
    hapticTap()
    const cur = rawValueRef.current
    if (!cur) return
    const next = cur.slice(0, -1)
    applyRawValue(next === '0.' ? '' : next)
  }

  const pressClear = () => {
    hapticImpact('light')
    applyRawValue('')
  }

  const startBackspaceHold = () => {
    pressBackspace()
    if (backspaceTimerRef.current !== null) {
      window.clearTimeout(backspaceTimerRef.current)
    }
    backspaceTimerRef.current = window.setTimeout(() => {
      pressClear()
      backspaceTimerRef.current = null
    }, 440)
  }

  const cancelBackspaceHold = () => {
    if (backspaceTimerRef.current !== null) {
      window.clearTimeout(backspaceTimerRef.current)
      backspaceTimerRef.current = null
    }
  }

  if (!active) return null

  const currencyLabel =
    active.currency === 'EUR' ? '€' : active.currency === 'USD' ? '$' : 'FCFA'
  const quickIncrements =
    active.currency === 'FCFA'
      ? [
          { label: '+10k', value: 10000 },
          { label: '+50k', value: 50000 },
          { label: '+100k', value: 100000 },
          { label: '+500k', value: 500000 },
        ]
      : [
          { label: '+50', value: 50 },
          { label: '+100', value: 100 },
          { label: '+500', value: 500 },
        ]

  return (
    <div
      ref={keypadRootRef}
      className="fixed inset-x-0 bottom-0 z-[100005] lg:hidden select-none animate-in slide-in-from-bottom duration-150"
      role="dialog"
      aria-label="Clavier de saisie de montant"
    >
      <div
        className="bg-[#ECEFF4] dark:bg-[#111318] border-t border-slate-300/80 dark:border-[#242935] shadow-[0_-10px_30px_rgba(15,23,42,0.14)] dark:shadow-[0_-10px_30px_rgba(0,0,0,0.6)]"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        {/* 1. Barre supérieure fine (48px) : Libellé + Montant en direct + OK bleu */}
        <div className="bg-white dark:bg-[#161920] border-b border-slate-200/80 dark:border-[#222733] px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate leading-none">
              {active.label}
            </p>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-lg font-black text-slate-900 dark:text-[#F1F5F9] tabular-nums tracking-tight truncate leading-none">
                {formatDisplayNumber(rawValue)}
              </span>
              <span className="text-[11px] font-extrabold text-blue-600 dark:text-[#60A5FA] shrink-0">
                {currencyLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                closeKeypad(true)
              }}
              className="h-9 px-4 rounded-xl bg-blue-600 text-white text-xs font-black tracking-wide inline-flex items-center gap-1 active:scale-95 transition cursor-pointer"
            >
              <Check size={14} strokeWidth={2.8} />
              <span>OK</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                closeKeypad(false)
              }}
              aria-label="Fermer"
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-500 dark:text-[#A8B1C2] flex items-center justify-center active:scale-90 transition cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 2. Bandeau ultra-fin de raccourcis + Effacer */}
        <div className="px-2 pt-2 pb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {quickIncrements.map((q) => (
            <button
              key={q.value}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                pressQuickAdd(q.value)
              }}
              className="h-7 px-2.5 rounded-lg bg-white dark:bg-[#1B1F28] border border-slate-200/90 dark:border-[#262C3A] text-[11px] font-extrabold text-slate-700 dark:text-[#CBD5E1] tabular-nums whitespace-nowrap shrink-0 active:bg-blue-600 active:text-white active:scale-95 transition cursor-pointer"
            >
              {q.label}
            </button>
          ))}

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault()
              pressClear()
            }}
            className="ml-auto h-7 px-2.5 rounded-lg bg-slate-200/80 dark:bg-[#1E222B] text-[11px] font-extrabold text-slate-600 dark:text-[#9AA3B2] whitespace-nowrap shrink-0 active:scale-95 transition cursor-pointer"
          >
            Effacer
          </button>
        </div>

        {/* 3. Pavé numérique style bancaire iOS (frappe instantanée onPointerDown) */}
        <div className="px-2 pb-1 grid grid-cols-3 gap-1.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                pressDigit(digit)
              }}
              className="h-12 rounded-xl bg-white dark:bg-[#1B1F28] shadow-[0_1px_0_rgba(15,23,42,0.14)] dark:shadow-none dark:border dark:border-[#262C3A] text-[22px] font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums flex items-center justify-center active:bg-slate-200 dark:active:bg-[#2563EB] active:scale-[0.97] transition-transform duration-75 cursor-pointer"
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault()
              pressDigit(active.allowDecimal ? '.' : '000')
            }}
            className="h-12 rounded-xl bg-[#DFE4EC] dark:bg-[#161920] dark:border dark:border-[#242935] text-base font-black text-slate-700 dark:text-[#CBD5E1] tabular-nums flex items-center justify-center active:bg-slate-300 dark:active:bg-[#2563EB] active:scale-[0.97] transition-transform duration-75 cursor-pointer"
          >
            {active.allowDecimal ? ',' : '000'}
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault()
              pressDigit('0')
            }}
            className="h-12 rounded-xl bg-white dark:bg-[#1B1F28] shadow-[0_1px_0_rgba(15,23,42,0.14)] dark:shadow-none dark:border dark:border-[#262C3A] text-[22px] font-bold text-slate-900 dark:text-[#F1F5F9] tabular-nums flex items-center justify-center active:bg-slate-200 dark:active:bg-[#2563EB] active:scale-[0.97] transition-transform duration-75 cursor-pointer"
          >
            0
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault()
              startBackspaceHold()
            }}
            onPointerUp={cancelBackspaceHold}
            onPointerLeave={cancelBackspaceHold}
            onPointerCancel={cancelBackspaceHold}
            aria-label="Effacer un chiffre (appui long : tout effacer)"
            className="h-12 rounded-xl bg-[#DFE4EC] dark:bg-[#161920] dark:border dark:border-[#242935] text-slate-700 dark:text-[#CBD5E1] flex items-center justify-center active:bg-slate-300 dark:active:bg-[#262C3A] active:scale-[0.97] transition-transform duration-75 cursor-pointer"
          >
            <Delete size={21} />
          </button>
        </div>
      </div>
    </div>
  )
}
