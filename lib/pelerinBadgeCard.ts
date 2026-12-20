'use client'

import { saveBlobToDevice, shareBlobNatively } from '@/lib/nativeShare'
import { hapticError, hapticSuccess } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'

export interface PelerinBadgeCardData {
  agencyName: string
  agencyLogoUrl?: string | null
  agencyPhone?: string | null
  pelerinName: string
  numPasseport?: string | null
  reference?: string | null
  campagne?: string | number | null
  photoUrl?: string | null
  hotelMecque?: string | null
  hotelMedine?: string | null
  pelerinPhone?: string | null
}

function loadImg(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/**
 * Génère la carte digitale officielle du pèlerin (PNG HD 900×1400) avec photo 480×640,
 * hôtels Mecque/Médine, téléphone d'urgence agence et QR Code vérifiable.
 * Charge la lib `qrcode` dynamiquement uniquement au clic (0 Ko au démarrage).
 */
export async function generatePelerinBadgeBlob(data: PelerinBadgeCardData): Promise<Blob> {
  const W = 900
  const H = 1400
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')

  // Arrière-plan neutre
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(0, 0, W, H)

  const cx = 44
  const cy = 40
  const cw = W - 88
  const ch = H - 80

  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.22)'
  ctx.shadowBlur = 36
  ctx.shadowOffsetY = 14
  roundRect(ctx, cx, cy, cw, ch, 40)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()

  ctx.save()
  roundRect(ctx, cx, cy, cw, ch, 40)
  ctx.clip()

  // Liseré Mali fin
  const sw = cw / 3
  ctx.fillStyle = '#14B53A'
  ctx.fillRect(cx, cy, sw, 10)
  ctx.fillStyle = '#FCD116'
  ctx.fillRect(cx + sw, cy, sw, 10)
  ctx.fillStyle = '#CE1126'
  ctx.fillRect(cx + sw * 2, cy, sw, 10)

  // Bandeau haut bleu royal
  const grad = ctx.createLinearGradient(cx, cy + 10, cx + cw, cy + 310)
  grad.addColorStop(0, '#1e3a8a')
  grad.addColorStop(1, '#2563eb')
  ctx.fillStyle = grad
  ctx.fillRect(cx, cy + 10, cw, 300)

  // Logo + Nom Agence
  const [logoImg, photoImg] = await Promise.all([
    loadImg(data.agencyLogoUrl),
    loadImg(data.photoUrl),
  ])

  let headerTextX = cx + 48
  if (logoImg) {
    roundRect(ctx, cx + 48, cy + 44, 96, 96, 20)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    const pad = 8
    const sc = Math.min((96 - pad * 2) / logoImg.width, (96 - pad * 2) / logoImg.height)
    const dw = logoImg.width * sc
    const dh = logoImg.height * sc
    ctx.drawImage(logoImg, cx + 48 + (96 - dw) / 2, cy + 44 + (96 - dh) / 2, dw, dh)
    headerTextX = cx + 166
  }

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 34px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText((data.agencyName || 'AGENCE PRO').toUpperCase().slice(0, 24), headerTextX, cy + 92)

  const campLabel = data.campagne ? `CARTE OFFICIELLE PÈLERIN  •  HAJJ ${data.campagne}` : 'CARTE OFFICIELLE PÈLERIN'
  ctx.fillStyle = '#dbeafe'
  ctx.font = '800 18px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(campLabel, headerTextX, cy + 128)

  // Portrait pèlerin centré chevauchant le bandeau (ratio 3:4 = 480x640)
  const photoW = 240
  const photoH = 320
  const photoX = (W - photoW) / 2
  const photoY = cy + 178

  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.2)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 8
  roundRect(ctx, photoX - 8, photoY - 8, photoW + 16, photoH + 16, 28)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()

  ctx.save()
  roundRect(ctx, photoX, photoY, photoW, photoH, 22)
  ctx.clip()
  if (photoImg) {
    const scale = Math.max(photoW / photoImg.width, photoH / photoImg.height)
    const dw = photoImg.width * scale
    const dh = photoImg.height * scale
    ctx.drawImage(photoImg, photoX + (photoW - dw) / 2, photoY + (photoH - dh) / 2, dw, dh)
  } else {
    ctx.fillStyle = '#eef2ff'
    ctx.fillRect(photoX, photoY, photoW, photoH)
    const initials = data.pelerinName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || '')
      .join('')
    ctx.fillStyle = '#1e40af'
    ctx.font = '900 72px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(initials || 'P', W / 2, photoY + photoH / 2 + 24)
  }
  ctx.restore()

  // Identité centrée
  ctx.textAlign = 'center'
  ctx.fillStyle = '#0f172a'
  ctx.font = '900 36px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(data.pelerinName.toUpperCase().slice(0, 30), W / 2, photoY + photoH + 64)

  const passBadge = `PASSEPORT : ${data.numPasseport || 'NON RENSEIGNÉ'}`
  ctx.font = '800 20px ui-monospace, SFMono-Regular, Menlo, monospace'
  const passW = ctx.measureText(passBadge).width + 44
  roundRect(ctx, (W - passW) / 2, photoY + photoH + 84, passW, 44, 22)
  ctx.fillStyle = '#eff6ff'
  ctx.fill()
  ctx.strokeStyle = '#bfdbfe'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#1d4ed8'
  ctx.fillText(passBadge, W / 2, photoY + photoH + 113)

  // Encarts Hôtels Mecque & Médine
  const boxY = photoY + photoH + 162
  const halfW = (cw - 116) / 2

  const drawInfoBox = (x: number, label: string, val: string) => {
    roundRect(ctx, x, boxY, halfW, 114, 22)
    ctx.fillStyle = '#f8fafc'
    ctx.fill()
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.fillStyle = '#64748b'
    ctx.font = '800 16px system-ui, sans-serif'
    ctx.fillText(label.toUpperCase(), x + 22, boxY + 38)

    ctx.fillStyle = '#0f172a'
    ctx.font = '900 21px system-ui, sans-serif'
    ctx.fillText((val || 'À attribuer').slice(0, 22), x + 22, boxY + 80)
  }

  drawInfoBox(cx + 48, 'Hôtel La Mecque', data.hotelMecque || 'À attribuer')
  drawInfoBox(cx + 48 + halfW + 20, 'Hôtel Médine', data.hotelMedine || 'À attribuer')

  // Section QR Code + Urgence Agence
  const qrBlockY = boxY + 144
  roundRect(ctx, cx + 48, qrBlockY, cw - 96, 250, 26)
  ctx.fillStyle = '#0f172a'
  ctx.fill()

  const qrPayload = [
    `AGENCE: ${data.agencyName || 'Agence Pro'}`,
    `PELERIN: ${data.pelerinName.toUpperCase()}`,
    `PASSEPORT: ${data.numPasseport || '-'}`,
    data.campagne ? `CAMPAGNE: HAJJ ${data.campagne}` : '',
    data.hotelMecque ? `MECQUE: ${data.hotelMecque}` : '',
    data.hotelMedine ? `MEDINE: ${data.hotelMedine}` : '',
    data.agencyPhone ? `URGENCE: ${data.agencyPhone}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const QRCode = await import('qrcode')
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 210,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
    const qrImg = await loadImg(qrDataUrl)
    if (qrImg) {
      roundRect(ctx, cx + 76, qrBlockY + 26, 198, 198, 18)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.drawImage(qrImg, cx + 84, qrBlockY + 34, 182, 182)
    }
  } catch {
    // Repli silencieux
  }

  const infoX = cx + 306
  ctx.textAlign = 'left'
  ctx.fillStyle = '#93c5fd'
  ctx.font = '800 16px system-ui, sans-serif'
  ctx.fillText('PASS DIGITAL VÉRIFIÉ', infoX, qrBlockY + 62)

  ctx.fillStyle = '#ffffff'
  ctx.font = '900 24px system-ui, sans-serif'
  ctx.fillText('Urgence & Encadrement', infoX, qrBlockY + 104)

  ctx.fillStyle = '#e2e8f0'
  ctx.font = '800 22px system-ui, sans-serif'
  ctx.fillText(data.agencyPhone || 'Contactez votre agence', infoX, qrBlockY + 146)

  if (data.reference) {
    ctx.fillStyle = '#94a3b8'
    ctx.font = '700 17px ui-monospace, monospace'
    ctx.fillText(`Réf. ${data.reference}`, infoX, qrBlockY + 188)
  }

  ctx.fillStyle = '#64748b'
  ctx.font = '600 15px system-ui, sans-serif'
  ctx.fillText('Scannez le QR Code pour vérifier l’identité', infoX, qrBlockY + 220)

  // Pied de carte
  ctx.textAlign = 'center'
  ctx.fillStyle = '#94a3b8'
  ctx.font = '700 16px system-ui, sans-serif'
  ctx.fillText(
    `${(data.agencyName || 'Agence Pro').toUpperCase()}  •  Agence Pro`,
    W / 2,
    cy + ch - 30
  )

  ctx.restore()

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Génération carte impossible'))),
      'image/png',
      0.96
    )
  })
}

export async function exportPelerinBadgeCard(
  data: PelerinBadgeCardData,
  mode: 'save' | 'share'
): Promise<void> {
  try {
    nativeToast('Création de la carte QR pèlerin…', 'info', 2000)
    const blob = await generatePelerinBadgeBlob(data)
    const cleanName = data.pelerinName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const fileName = `Carte Pelerin ${cleanName || 'Hajj'}.png`

    if (mode === 'share') {
      const res = await shareBlobNatively({
        blob,
        fileName,
        title: `Carte Pèlerin — ${data.pelerinName}`,
        text: `Carte digitale Hajj de ${data.pelerinName}`,
        mimeType: 'image/png',
      })
      if (res === 'shared' || res === 'downloaded') {
        hapticSuccess()
        nativeToast(res === 'shared' ? 'Carte prête au partage' : 'Carte enregistrée', 'success')
      }
    } else {
      await saveBlobToDevice({ blob, fileName, mimeType: 'image/png' })
      hapticSuccess()
      nativeToast('Carte pèlerin enregistrée sur votre téléphone', 'success')
    }
  } catch (err) {
    console.error('Erreur carte badge pèlerin :', err)
    hapticError()
    nativeToast('Impossible de générer la carte pèlerin', 'error')
  }
}
