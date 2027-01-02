'use client'

import { saveBlobToDevice, shareBlobNatively } from '@/lib/nativeShare'
import { hapticError, hapticSuccess } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'

export interface ReceiptPngData {
  agencyName: string
  agencyLogoUrl?: string | null
  agencyPhone?: string | null
  agencyAddress?: string | null
  pelerinName: string
  numPasseport?: string | null
  amountLabel: string
  totalPaidLabel: string
  remainingLabel: string
  paymentMode: string
  dateLabel: string
  reference: string
  isTotalReceipt?: boolean
  authenticitySeal?: string
  qrDataUrl?: string
}

function loadCanvasImage(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function drawRoundedRect(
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
 * Génère un reçu de paiement visuel HD (PNG 900×1220) optimisé pour lecture instantanée sur WhatsApp.
 * 100 % Canvas natif (0 Ko de dépendance externe).
 */
export async function generateReceiptPngBlob(data: ReceiptPngData): Promise<Blob> {
  const hasQr = Boolean(data.qrDataUrl || data.authenticitySeal)
  const W = 900
  const H = hasQr ? 1420 : 1220
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')

  // Fond extérieur ardoise clair
  ctx.fillStyle = '#f1f5f9'
  ctx.fillRect(0, 0, W, H)

  // Carte reçu principale blanche
  const cardX = 48
  const cardY = 44
  const cardW = W - 96
  const cardH = H - 88

  ctx.save()
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)'
  ctx.shadowBlur = 32
  ctx.shadowOffsetY = 12
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()

  // Clip à la carte
  ctx.save()
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36)
  ctx.clip()

  // Liseré tricolore Mali en haut
  const stripeW = cardW / 3
  ctx.fillStyle = '#14B53A'
  ctx.fillRect(cardX, cardY, stripeW, 8)
  ctx.fillStyle = '#FCD116'
  ctx.fillRect(cardX + stripeW, cardY, stripeW, 8)
  ctx.fillStyle = '#CE1126'
  ctx.fillRect(cardX + stripeW * 2, cardY, stripeW, 8)

  // Bandeau en-tête bleu marine
  const headerH = 228
  const grad = ctx.createLinearGradient(cardX, cardY + 8, cardX + cardW, cardY + headerH)
  grad.addColorStop(0, '#0f172a')
  grad.addColorStop(1, '#1e3a8a')
  ctx.fillStyle = grad
  ctx.fillRect(cardX, cardY + 8, cardW, headerH)

  // Logo agence
  const logoImg = await loadCanvasImage(data.agencyLogoUrl)
  let titleX = cardX + 52
  if (logoImg) {
    drawRoundedRect(ctx, cardX + 48, cardY + 56, 112, 112, 22)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    const pad = 10
    const scale = Math.min((112 - pad * 2) / logoImg.width, (112 - pad * 2) / logoImg.height)
    const dw = logoImg.width * scale
    const dh = logoImg.height * scale
    ctx.drawImage(
      logoImg,
      cardX + 48 + (112 - dw) / 2,
      cardY + 56 + (112 - dh) / 2,
      dw,
      dh
    )
    titleX = cardX + 184
  }

  // Nom d'agence grand format
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 34px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText((data.agencyName || 'AGENCE PRO').toUpperCase().slice(0, 26), titleX, cardY + 104)

  // Badge type reçu
  const badgeText = data.isTotalReceipt ? 'RÉCAPITULATIF DES PAIEMENTS' : 'REÇU DE PAIEMENT OFFICIEL'
  ctx.font = '800 18px system-ui, -apple-system, Segoe UI, sans-serif'
  const badgeW = ctx.measureText(badgeText).width + 36
  drawRoundedRect(ctx, titleX, cardY + 124, badgeW, 38, 19)
  ctx.fillStyle = 'rgba(255,255,255,0.16)'
  ctx.fill()
  ctx.fillStyle = '#dbeafe'
  ctx.fillText(badgeText, titleX + 18, cardY + 149)

  // Contact agence
  const contactLine = [data.agencyPhone, data.agencyAddress].filter(Boolean).join('  •  ')
  if (contactLine) {
    ctx.fillStyle = 'rgba(219, 234, 254, 0.85)'
    ctx.font = '600 17px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText(contactLine.slice(0, 52), titleX, cardY + 196)
  }

  // Bloc montant mis en avant
  let y = cardY + headerH + 46
  drawRoundedRect(ctx, cardX + 48, y, cardW - 96, 170, 26)
  ctx.fillStyle = '#ecfdf5'
  ctx.fill()
  ctx.strokeStyle = '#a7f3d0'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = '#047857'
  ctx.font = '800 18px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(data.isTotalReceipt ? 'TOTAL ENCAISSÉ' : 'MONTANT VERSÉ', cardX + 82, y + 48)

  ctx.fillStyle = '#064e3b'
  ctx.font = '900 54px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(data.amountLabel, cardX + 82, y + 118)

  // Tampon "VALIDÉ ✓"
  drawRoundedRect(ctx, cardX + cardW - 220, y + 58, 138, 48, 24)
  ctx.fillStyle = '#059669'
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = '900 19px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText('VALIDÉ ✓', cardX + cardW - 196, y + 89)

  // Tableau des détails
  y += 216
  const rows: Array<[string, string, string?]> = [
    ['Pèlerin', data.pelerinName.toUpperCase() || '—', '#0f172a'],
    ['N° Passeport', data.numPasseport || '—', '#1e293b'],
    ['Mode de règlement', data.paymentMode || 'ESPÈCES', '#1e293b'],
    ['Date d’opération', data.dateLabel, '#1e293b'],
    ['Référence reçu', data.reference, '#2563eb'],
    ['Total cumulé payé', data.totalPaidLabel, '#047857'],
    ['Reste à payer', data.remainingLabel, '#b91c1c'],
  ]

  rows.forEach(([label, value, color], idx) => {
    const rowY = y + idx * 72
    if (idx > 0) {
      ctx.strokeStyle = '#e2e8f0'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(cardX + 48, rowY - 12)
      ctx.lineTo(cardX + cardW - 48, rowY - 12)
      ctx.stroke()
    }
    ctx.fillStyle = '#64748b'
    ctx.font = '700 20px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(label, cardX + 52, rowY + 26)

    ctx.fillStyle = color || '#0f172a'
    ctx.font = '900 22px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(value.slice(0, 34), cardX + cardW - 52, rowY + 26)
  })

  // Bloc QR Code d'authenticité infalsifiable (#14)
  if (hasQr) {
    const qrBoxY = y + rows.length * 72 + 16
    const qrBoxH = 166
    drawRoundedRect(ctx, cardX + 48, qrBoxY, cardW - 96, qrBoxH, 22)
    ctx.fillStyle = '#f8fafc'
    ctx.fill()
    ctx.strokeStyle = '#e2e8f0'
    ctx.lineWidth = 1.5
    ctx.stroke()

    const qrImg = await loadCanvasImage(data.qrDataUrl)
    if (qrImg) {
      drawRoundedRect(ctx, cardX + 68, qrBoxY + 18, 130, 130, 14)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.drawImage(qrImg, cardX + 74, qrBoxY + 24, 118, 118)
    }

    const textStartX = qrImg ? cardX + 220 : cardX + 72
    ctx.textAlign = 'left'
    ctx.fillStyle = '#0f172a'
    ctx.font = '800 20px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText('CERTIFICAT D’AUTHENTICITÉ', textStartX, qrBoxY + 56)

    if (data.authenticitySeal) {
      ctx.fillStyle = '#2563eb'
      ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillText(`Sceau : ${data.authenticitySeal}`, textStartX, qrBoxY + 94)
    }

    ctx.fillStyle = '#64748b'
    ctx.font = '600 16px system-ui, -apple-system, Segoe UI, sans-serif'
    ctx.fillText('Scannez ce QR Code pour vérifier ce reçu en ligne.', textStartX, qrBoxY + 130)
  }

  // Pied de reçu
  ctx.textAlign = 'center'
  ctx.fillStyle = '#94a3b8'
  ctx.font = '700 16px system-ui, -apple-system, Segoe UI, sans-serif'
  ctx.fillText(
    `${(data.agencyName || 'Agence Pro').toUpperCase()}  •  Reçu généré sur Agence Pro`,
    W / 2,
    cardY + cardH - 36
  )

  ctx.restore()

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Génération PNG impossible'))),
      'image/png',
      0.96
    )
  })
}

export async function exportReceiptPng(
  data: ReceiptPngData,
  mode: 'save' | 'share'
): Promise<void> {
  try {
    const blob = await generateReceiptPngBlob(data)
    const cleanName = data.pelerinName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\\/:*?"<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const fileName = `Recu ${cleanName || 'Pelerin'} ${data.reference}.png`

    if (mode === 'share') {
      const res = await shareBlobNatively({
        blob,
        fileName,
        title: `Reçu de paiement — ${data.pelerinName}`,
        text: `Reçu ${data.reference} • ${data.amountLabel}`,
        mimeType: 'image/png',
      })
      if (res === 'shared' || res === 'downloaded') {
        hapticSuccess()
        nativeToast(res === 'shared' ? 'Reçu image prêt au partage' : 'Reçu image enregistré', 'success')
      }
    } else {
      await saveBlobToDevice({ blob, fileName, mimeType: 'image/png' })
      hapticSuccess()
      nativeToast('Reçu image enregistré sur votre téléphone', 'success')
    }
  } catch (err) {
    console.error('Erreur reçu PNG :', err)
    hapticError()
    nativeToast("Impossible de générer l'image du reçu", 'error')
  }
}
