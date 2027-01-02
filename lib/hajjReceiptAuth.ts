import { normalizeHajjCurrency, type HajjCurrency } from '@/lib/hajjCurrency'

const RECEIPT_SEAL_SALT = 'AGENCEPRO_HAJJ_SEAL_V1_2027'
const DEFAULT_PUBLIC_ORIGIN = 'https://gestion-pelerins.vercel.app'

export interface OfficialReceiptInput {
  kind: 'single' | 'total'
  campagne?: number | string | null
  pelerinId: string
  pelerinName: string
  numPasseport?: string | null
  paymentId?: string | null
  paymentDate?: string | null
  amount: number
  devise?: string | null
  agenceName?: string | null
  sequenceIndex?: number
}

export interface SignedReceiptPayload {
  v: 1
  ref: string
  k: 's' | 't'
  ag: string
  pl: string
  pp: string
  amt: number
  cur: HajjCurrency
  dt: string
  seal: string
}

function stableHash32(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Génère un numéro officiel structuré et déterministe (ex: REC-2027-00142 ou REC-2027-T4821)
 * pour chaque versement ou reçu récapitulatif afin qu'un même paiement conserve toujours
 * son numéro exact sur tous les appareils.
 */
export function formatOfficialReceiptNumber(params: {
  kind: 'single' | 'total'
  campagne?: number | string | null
  pelerinId: string
  paymentId?: string | null
  sequenceIndex?: number
}): string {
  const year =
    params.campagne && String(params.campagne).trim() !== ''
      ? String(params.campagne).trim().replace(/\D/g, '').slice(0, 4) ||
        String(new Date().getFullYear())
      : String(new Date().getFullYear())

  if (params.kind === 'total') {
    const code = String((stableHash32(`${params.pelerinId}|TOTAL|${year}`) % 89999) + 10000)
    return `REC-${year}-T${code}`
  }

  const seed = params.paymentId
    ? `${params.paymentId}|${params.pelerinId}`
    : `${params.pelerinId}|${params.sequenceIndex || 1}`
  const seqNum = String((stableHash32(seed) % 89999) + 10000)
  return `REC-${year}-${seqNum}`
}

async function sha256Hex(message: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(message)
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  // Fallback synchrone déterministe si Web Crypto indisponible
  const h1 = stableHash32(message).toString(16).padStart(8, '0')
  const h2 = stableHash32(`${message}|2`).toString(16).padStart(8, '0')
  return `${h1}${h2}`
}

/**
 * Calcule un sceau cryptographique à 8 caractères (XXXX-XXXX) lié au numéro,
 * au montant exact, à la devise, au pèlerin et à la date.
 */
export async function computeReceiptSeal(fields: {
  ref: string
  agenceName: string
  pelerinName: string
  passport: string
  amount: number
  devise: HajjCurrency
  date: string
  kind: 's' | 't'
}): Promise<string> {
  const canonical = [
    RECEIPT_SEAL_SALT,
    fields.ref.trim().toUpperCase(),
    fields.kind,
    fields.agenceName.trim().toUpperCase(),
    fields.pelerinName.trim().toUpperCase(),
    fields.passport.trim().toUpperCase(),
    String(Math.round(Number(fields.amount || 0))),
    fields.devise,
    fields.date.trim(),
  ].join('|')

  const hex = (await sha256Hex(canonical)).toUpperCase()
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}`
}

function toBase64Url(json: string): string {
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(token: string): string {
  const normalized = token.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

export async function buildSignedReceiptMeta(input: OfficialReceiptInput & {
  origin?: string
}): Promise<{
  ref: string
  seal: string
  verifyUrl: string
  qrDataUrl: string
}> {
  const devise = normalizeHajjCurrency(input.devise)
  const ref = formatOfficialReceiptNumber({
    kind: input.kind,
    campagne: input.campagne,
    pelerinId: input.pelerinId,
    paymentId: input.paymentId,
    sequenceIndex: input.sequenceIndex,
  })
  const agenceName = (input.agenceName || 'Agence Pro').trim()
  const pelerinName = (input.pelerinName || 'Pèlerin').trim()
  const passport = (input.numPasseport || '-').trim()
  const amount = Math.round(Number(input.amount || 0))
  const date =
    (input.paymentDate || '').trim() ||
    new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
  const kindCode: 's' | 't' = input.kind === 'total' ? 't' : 's'

  const seal = await computeReceiptSeal({
    ref,
    agenceName,
    pelerinName,
    passport,
    amount,
    devise,
    date,
    kind: kindCode,
  })

  const payload: SignedReceiptPayload = {
    v: 1,
    ref,
    k: kindCode,
    ag: agenceName.slice(0, 48),
    pl: pelerinName.slice(0, 56),
    pp: passport.slice(0, 24),
    amt: amount,
    cur: devise,
    dt: date.slice(0, 32),
    seal,
  }

  const token = toBase64Url(JSON.stringify(payload))
  const baseOrigin =
    input.origin ||
    (typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : DEFAULT_PUBLIC_ORIGIN)
  const verifyUrl = `${baseOrigin}/suivi?verify=${encodeURIComponent(token)}`

  let qrDataUrl = ''
  try {
    const QRCode = await import('qrcode')
    qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
  } catch {
    qrDataUrl = ''
  }

  return { ref, seal, verifyUrl, qrDataUrl }
}

/**
 * Vérifie l'authenticité cryptographique d'un token QR de reçu (100 % autonome, fonctionne même hors-ligne).
 */
export async function verifyReceiptToken(token: string): Promise<{
  valid: boolean
  payload?: SignedReceiptPayload
  reason?: string
}> {
  try {
    const raw = fromBase64Url(token.trim())
    const parsed = JSON.parse(raw) as Partial<SignedReceiptPayload>
    if (
      parsed.v !== 1 ||
      !parsed.ref ||
      !parsed.ag ||
      !parsed.pl ||
      typeof parsed.amt !== 'number' ||
      !parsed.cur ||
      !parsed.dt ||
      !parsed.seal
    ) {
      return { valid: false, reason: 'Format de reçu invalide.' }
    }

    const expectedSeal = await computeReceiptSeal({
      ref: parsed.ref,
      agenceName: parsed.ag,
      pelerinName: parsed.pl,
      passport: parsed.pp || '-',
      amount: parsed.amt,
      devise: normalizeHajjCurrency(parsed.cur),
      date: parsed.dt,
      kind: parsed.k === 't' ? 't' : 's',
    })

    if (expectedSeal !== parsed.seal) {
      return {
        valid: false,
        payload: parsed as SignedReceiptPayload,
        reason: 'Signature cryptographique non conforme : ce reçu a peut-être été modifié.',
      }
    }

    return {
      valid: true,
      payload: parsed as SignedReceiptPayload,
    }
  } catch {
    return { valid: false, reason: 'Code de vérification illisible ou corrompu.' }
  }
}
