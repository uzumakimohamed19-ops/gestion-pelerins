'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Check, Delete, RotateCcw, X } from 'lucide-react'
import { hapticImpact, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'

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
    const explicitLabel = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(input.id)}"]`)
    if (explicitLabel?.textContent?.trim()) {
      bestLabel = bestLabel || explicitLabel.textContent.trim()
      parts.push(explicitLabel.textContent.trim())
    }
  }

  const wrappingLabel = input.closest('label')
  if (wrappingLabel?.textContent?.trim()) {
    const clean = wrappingLabel.textContent.trim().slice(0, 60)
    bestLabel = bestLabel || clean
    parts.push(clean)
  }

  // Chercher le label frère au-dessus dans le bloc parent direct ou grand-parent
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

  const cleanLabel = (bestLabel || input.placeholder || 'Saisie du montant')
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 42)

  return {
    label: cleanLabel || 'Saisie du montant',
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
  if (['password', 'email', 'tel', 'search', 'date', 'datetime-local', 'time', 'month', 'week', 'color', 'file', 'checkbox', 'radio', 'range'].includes(type)) {
    return null
  }

  const inputMode = (input.getAttribute('inputmode') || '').toLowerCase()
  const isNumericLike = type === 'number' || inputMode === 'numeric' || inputMode === 'decimal'
  if (!isNumericLike && opt !== 'true') return null

  // Exclure les champs courts type PIN / code 4-6 chiffres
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
 * Clavier numérique natif intégré Agence Pro pour la saisie de tous les montants sur mobile.
 * Remplace le clavier système sur tous les champs financiers (/hajj et /agence) avec
 * formatage en temps réel, boutons rapides par devise, retours haptiques et mode sombre/clair.
 */
export default function NativeAmountKeypad() {
  const pathname = usePathname()
  const [active, setActive] = useState<ActiveAmountTarget | null>(null)
  const [rawValue, setRawValue] = useState<string>('')
  const activeRef = useRef<ActiveAmountTarget | null>(null)
  const keypadRootRef = useRef<HTMLDivElement | null>(null)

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

  const closeKeypad = useCallback(
    (confirm = false) => {
      const current = activeRef.current
      if (!current) return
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
      setActive(null)
      document.documentElement.removeAttribute('data-keyboard-open')
    },
    [restoreTargetInput]
  )

  useRegisterBackOverlay(Boolean(active), () => closeKeypad(false))

  // Fermer proprement lors d'un changement de page
  useEffect(() => {
    if (activeRef.current) {
      restoreTargetInput(activeRef.current)
      activeRef.current = null
      setActive(null)
      document.documentElement.removeAttribute('data-keyboard-open')
    }
  }, [pathname, restoreTargetInput])

  // Interception globale sur mobile (< 1024 px) de tout tap sur un champ montant
  useEffect(() => {
    if (typeof window === 'undefined') return
    const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/'
    if (EXCLUDED_ROUTES.has(cleanPath)) return

    const openForInput = (input: HTMLInputElement, e?: Event) => {
      if (window.innerWidth >= 1024) return
      const detected = isAmountInput(input)
      if (!detected) return

      if (e) {
        e.preventDefault()
      }

      if (activeRef.current && activeRef.current.input !== input) {
        restoreTargetInput(activeRef.current)
      }

      // Bloquer l'apparition du clavier système Android/iOS
      input.readOnly = true
      input.setAttribute('inputmode', 'none')
      input.setAttribute('data-ap-keypad-active', '1')
      try {
        input.blur()
      } catch {}

      const initialRaw = extractRawNumber(input.value, detected.allowDecimal)
      activeRef.current = detected
      setActive(detected)
      setRawValue(initialRaw)
      document.documentElement.setAttribute('data-keyboard-open', '1')
      hapticTap()

      // Remonter le champ confortablement au-dessus du clavier intégré
      window.setTimeout(() => {
        try {
          input.scrollIntoView({ behavior: 'smooth', block: 'center' })
        } catch {}
      }, 90)
    }

    const onPointerDown = (e: PointerEvent) => {
      if (window.innerWidth >= 1024) return
      const target = e.target as HTMLElement | null
      if (!target) return
      if (keypadRootRef.current?.contains(target)) return

      const input = target.closest('input') as HTMLInputElement | null
      if (input) {
        if (isAmountInput(input)) {
          openForInput(input, e)
        } else if (activeRef.current) {
          closeKeypad(false)
        }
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
    // Borne de sécurité (max 12 chiffres entiers)
    const [intPart] = nextRaw.split('.')
    if (intPart && intPart.length > 12) return

    setRawValue(nextRaw)
    setReactInputValue(current.input, nextRaw)
  }, [])

  const handleDigit = (d: string) => {
    const current = activeRef.current
    if (!current) return
    hapticTap()

    if (d === '.') {
      if (!current.allowDecimal) return
      if (rawValue.includes('.')) return
      applyRawValue(rawValue ? `${rawValue}.` : '0.')
      return
    }

    if (d === '000') {
      if (!rawValue || rawValue === '0' || rawValue.includes('.')) return
      applyRawValue(`${rawValue}000`)
      return
    }

    if (rawValue.includes('.')) {
      const [, dec] = rawValue.split('.')
      if (dec && dec.length >= 2) return
      applyRawValue(`${rawValue}${d}`)
      return
    }

    if (!rawValue || rawValue === '0') {
      applyRawValue(d === '0' ? '0' : d)
    } else {
      applyRawValue(`${rawValue}${d}`)
    }
  }

  const handleQuickAdd = (delta: number) => {
    const current = activeRef.current
    if (!current) return
    hapticImpact('light')
    const base = parseFloat(rawValue || '0') || 0
    const sum = base + delta
    const nextRaw = current.allowDecimal && !Number.isInteger(sum) ? sum.toFixed(2) : String(Math.round(sum))
    applyRawValue(nextRaw)
  }

  const handleBackspace = () => {
    hapticTap()
    if (!rawValue) return
    const next = rawValue.slice(0, -1)
    applyRawValue(next === '0.' ? '' : next)
  }

  const handleClear = () => {
    hapticImpact('light')
    applyRawValue('')
  }

  if (!active) return null

  const currencyLabel =
    active.currency === 'EUR' ? '€' : active.currency === 'USD' ? '$' : 'FCFA'
  const quickIncrements =
    active.currency === 'FCFA'
      ? [
          { label: '+5 000', value: 5000 },
          { label: '+25 000', value: 25000 },
          { label: '+100 000', value: 100000 },
          { label: '+500 000', value: 500000 },
        ]
      : [
          { label: '+50', value: 50 },
          { label: '+100', value: 100 },
          { label: '+500', value: 500 },
          { label: '+1 000', value: 1000 },
        ]

  return (
    <div
      ref={keypadRootRef}
      className="fixed inset-x-0 bottom-0 z-[100005] lg:hidden select-none animate-in slide-in-from-bottom duration-200"
      role="dialog"
      aria-label="Clavier de saisie de montant"
    >
      {/* Légère zone de fermeture tactile au-dessus sans bloquer la lecture du champ */}
      <div className="bg-white dark:bg-[#161920] border-t border-slate-200/90 dark:border-[#242935] rounded-t-[1.75rem] shadow-[0_-16px_42px_rgba(15,23,42,0.16)] dark:shadow-[0_-16px_42px_rgba(0,0,0,0.55)]">
        {/* 1. Bandeau montant en direct */}
        <div className="px-4 pt-3 pb-2.5 border-b border-slate-100 dark:border-[#222733] flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 truncate">
              {active.label}
            </p>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-2xl font-black text-slate-900 dark:text-[#F1F5F9] tabular-nums tracking-tight truncate">
                {formatDisplayNumber(rawValue)}
              </span>
              <span className="text-xs font-black text-blue-600 dark:text-[#60A5FA] shrink-0">
                {currencyLabel}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => closeKeypad(false)}
            aria-label="Fermer le clavier"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#1E222B] text-slate-500 dark:text-[#A8B1C2] flex items-center justify-center active:scale-90 transition shrink-0 cursor-pointer"
          >
            <X size={17} />
          </button>
        </div>

        {/* 2. Raccourcis d'ajout rapide */}
        <div className="px-3.5 pt-2.5 pb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {quickIncrements.map((q) => (
            <button
              key={q.value}
              type="button"
              onClick={() => handleQuickAdd(q.value)}
              className="h-8 px-3 rounded-full bg-slate-100 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#242935] text-[11px] font-black text-slate-700 dark:text-[#D1D5DB] tabular-nums whitespace-nowrap shrink-0 active:scale-95 active:bg-blue-600 active:text-white transition cursor-pointer"
            >
              {q.label}
            </button>
          ))}
        </div>

        {/* 3. Pavé numérique 3×4 tactile */}
        <div className="px-3.5 pt-1.5 pb-2 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="h-12 rounded-2xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#242935] text-xl font-black text-slate-900 dark:text-[#F1F5F9] tabular-nums flex items-center justify-center active:bg-slate-900 active:text-white dark:active:bg-[#2563EB] active:scale-95 transition cursor-pointer"
            >
              {digit}
            </button>
          ))}

          {/* Touche gauche : , (si décimales) ou 000 (si FCFA) */}
          <button
            type="button"
            onClick={() => handleDigit(active.allowDecimal ? '.' : '000')}
            className="h-12 rounded-2xl bg-slate-100 dark:bg-[#1C2029] border border-slate-200/70 dark:border-[#242935] text-base font-black text-slate-700 dark:text-[#CBD5E1] tabular-nums flex items-center justify-center active:bg-slate-900 active:text-white dark:active:bg-[#2563EB] active:scale-95 transition cursor-pointer"
          >
            {active.allowDecimal ? ',' : '000'}
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded-2xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#242935] text-xl font-black text-slate-900 dark:text-[#F1F5F9] tabular-nums flex items-center justify-center active:bg-slate-900 active:text-white dark:active:bg-[#2563EB] active:scale-95 transition cursor-pointer"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Effacer un chiffre"
            className="h-12 rounded-2xl bg-slate-100 dark:bg-[#1C2029] border border-slate-200/70 dark:border-[#242935] text-slate-700 dark:text-[#CBD5E1] flex items-center justify-center active:bg-slate-900 active:text-white active:scale-95 transition cursor-pointer"
          >
            <Delete size={20} />
          </button>
        </div>

        {/* 4. Barre d'actions finale (Effacer + Valider) */}
        <div
          className="px-3.5 pt-1 flex items-center gap-2"
          style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={handleClear}
            className="h-11 px-4 rounded-2xl bg-slate-100 dark:bg-[#1E222B] border border-slate-200/70 dark:border-[#242935] text-xs font-extrabold text-slate-600 dark:text-[#A8B1C2] inline-flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer"
          >
            <RotateCcw size={14} />
            <span>Effacer</span>
          </button>

          <button
            type="button"
            onClick={() => closeKeypad(true)}
            className="flex-1 h-11 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer shadow-xs"
          >
            <Check size={16} strokeWidth={2.75} />
            <span>Valider</span>
          </button>
        </div>
      </div>
    </div>
  )
}
