'use client'

const CRED_KEY = (profileId: string) => `ap_webauthn_cred_${profileId}`

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToUint8Array(base64url: string): Uint8Array<ArrayBuffer> {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((base64url.length + 3) % 4)
  const binary = atob(padded)
  const buf = new ArrayBuffer(binary.length)
  const out = new Uint8Array(buf)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(length)
  const arr = new Uint8Array(buf)
  crypto.getRandomValues(arr)
  return arr
}

/**
 * Vérifie si l'appareil PWA (iOS Face ID / Touch ID ou Android Empreinte)
 * dispose d'un authentificateur biométrique plateforme via WebAuthn.
 */
export async function isWebAuthnPlatformAvailable(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.isSecureContext) return false
  if (typeof PublicKeyCredential === 'undefined' || !navigator.credentials) return false
  if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') {
    return false
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}

export function hasWebAuthnEnrollment(profileId: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return Boolean(localStorage.getItem(CRED_KEY(profileId)))
  } catch {
    return false
  }
}

export async function enrollWebAuthnForProfile(profileId: string, profileName: string): Promise<void> {
  const rpId = window.location.hostname
  const userIdBytes = new TextEncoder().encode(profileId.slice(0, 48))

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: {
        name: 'Agence Pro',
        id: rpId,
      },
      user: {
        id: userIdBytes,
        name: profileName || 'Utilisateur Agence Pro',
        displayName: profileName || 'Utilisateur Agence Pro',
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null

  if (!credential || !credential.rawId) {
    throw new Error('Activation biométrique annulée.')
  }

  localStorage.setItem(CRED_KEY(profileId), bufferToBase64Url(credential.rawId))
}

export async function verifyWebAuthnForProfile(profileId: string, profileName: string): Promise<void> {
  const storedId = localStorage.getItem(CRED_KEY(profileId))
  if (!storedId) {
    // Premier déverrouillage biométrique PWA sur cet appareil : enrôlement + vérification biométrique immédiate
    await enrollWebAuthnForProfile(profileId, profileName)
    return
  }

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        rpId: window.location.hostname,
        allowCredentials: [
          {
            id: base64UrlToUint8Array(storedId),
            type: 'public-key',
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })
    if (!assertion) {
      throw new Error('Vérification biométrique annulée.')
    }
  } catch (err) {
    // Si l'identifiant local a été révoqué par l'OS (changement biométrie), proposer le ré-enrôlement propre
    const name = (err as { name?: string })?.name
    if (name === 'InvalidStateError' || name === 'UnknownError') {
      localStorage.removeItem(CRED_KEY(profileId))
      await enrollWebAuthnForProfile(profileId, profileName)
      return
    }
    throw new Error('Authentification biométrique annulée ou refusée.')
  }
}
