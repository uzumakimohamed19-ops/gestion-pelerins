const TRACKING_SALT = 'AGENCEPRO_TRACKING_V1'
const DEFAULT_PUBLIC_ORIGIN = 'https://gestion-pelerins.vercel.app'
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'

function fnv1a(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Calcule un code d'accès privé à 6 caractères (ex: H7K9P2), déterministe pour chaque pèlerin,
 * utilisé pour déverrouiller le portail /suivi sans création de compte.
 */
export function computePilgrimTrackingCode(
  pelerinId: string,
  numPasseport?: string | null
): string {
  const cleanId = (pelerinId || '').trim().toLowerCase()
  const cleanPass = (numPasseport || '').replace(/\s+/g, '').toUpperCase()
  let h1 = fnv1a(`${TRACKING_SALT}|${cleanId}|${cleanPass}|1`)
  let h2 = fnv1a(`${TRACKING_SALT}|${cleanPass}|${cleanId}|2`)
  let code = ''
  for (let i = 0; i < 6; i++) {
    const val = i < 3 ? h1 : h2
    code += CODE_ALPHABET[val % CODE_ALPHABET.length]
    if (i < 3) h1 = Math.floor(h1 / CODE_ALPHABET.length)
    else h2 = Math.floor(h2 / CODE_ALPHABET.length)
  }
  return code
}

export function buildPilgrimTrackingUrl(params: {
  pelerinId: string
  numPasseport?: string | null
  origin?: string
}): string {
  const base =
    params.origin && params.origin.startsWith('http') && !params.origin.includes('localhost')
      ? params.origin
      : DEFAULT_PUBLIC_ORIGIN
  const code = computePilgrimTrackingCode(params.pelerinId, params.numPasseport)
  return `${base}/suivi?id=${encodeURIComponent(params.pelerinId)}&code=${encodeURIComponent(code)}`
}

export function buildPilgrimTrackingWhatsAppMessage(params: {
  pelerinName: string
  agenceName: string
  trackingUrl: string
  trackingCode: string
  numPasseport?: string | null
}): string {
  const name = params.pelerinName.trim() || 'Pèlerin'
  const agence = params.agenceName.trim() || 'Votre Agence Hajj'
  return [
    `🕋 *Suivi de votre dossier Hajj — ${agence}*`,
    '',
    `Bonjour *${name}*,`,
    `Vous pouvez consulter à tout moment l’avancement de votre dossier (passeport, visa, paiements, hôtel et vol) via votre lien privé :`,
    '',
    `🔗 ${params.trackingUrl}`,
    '',
    `🔐 Code d’accès : *${params.trackingCode}*`,
    params.numPasseport ? `📘 Passeport : *${params.numPasseport}*` : '',
    '',
    `Merci pour votre confiance.`,
  ]
    .filter(Boolean)
    .join('\n')
}
