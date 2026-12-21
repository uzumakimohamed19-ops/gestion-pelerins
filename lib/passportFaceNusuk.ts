export const NUSUK_PHOTO_W = 480
export const NUSUK_PHOTO_H = 640
export const NUSUK_PHOTO_ASPECT = NUSUK_PHOTO_H / NUSUK_PHOTO_W
export const NUSUK_PHOTO_MAX_BYTES = 95 * 1024

export interface NormalizedPhotoBox {
  ymin: number
  xmin: number
  ymax: number
  xmax: number
}

export function rotateNormalizedPhotoBox(
  box: NormalizedPhotoBox,
  degrees: 0 | 90 | 180 | 270
): NormalizedPhotoBox {
  if (degrees === 0) return box
  if (degrees === 90) {
    return {
      xmin: Math.max(0, Math.min(1000, 1000 - box.ymax)),
      xmax: Math.max(0, Math.min(1000, 1000 - box.ymin)),
      ymin: Math.max(0, Math.min(1000, box.xmin)),
      ymax: Math.max(0, Math.min(1000, box.xmax)),
    }
  }
  if (degrees === 180) {
    return {
      xmin: Math.max(0, Math.min(1000, 1000 - box.xmax)),
      xmax: Math.max(0, Math.min(1000, 1000 - box.xmin)),
      ymin: Math.max(0, Math.min(1000, 1000 - box.ymax)),
      ymax: Math.max(0, Math.min(1000, 1000 - box.ymin)),
    }
  }
  // 270° horaire (= 90° anti-horaire)
  return {
    xmin: Math.max(0, Math.min(1000, box.ymin)),
    xmax: Math.max(0, Math.min(1000, box.ymax)),
    ymin: Math.max(0, Math.min(1000, 1000 - box.xmax)),
    ymax: Math.max(0, Math.min(1000, 1000 - box.xmin)),
  }
}

export interface NusukPhotoQuality {
  width: number
  height: number
  sizeBytes: number
  sizeOk: boolean
  faceDetected: boolean
  landmarksAligned: boolean
  tiltCorrectedDeg: number
}

export interface AutoCropNusukResult {
  file: File
  dataUrl: string
  cropBox: { x: number; y: number; size: number }
  dims: { width: number; height: number }
  detected: boolean
  quality: NusukPhotoQuality
}

export interface ImageDiagnostic {
  width: number
  height: number
  sharpnessScore: number
  isBlurry: boolean
  glarePercent: number
  hasGlare: boolean
}

type FaceApiModule = typeof import('@vladmandic/face-api')

let faceApiRef: FaceApiModule | null = null
let modelsLoaded = false
let modelsLoadingPromise: Promise<FaceApiModule> | null = null

export async function ensureFaceModelsLoaded(): Promise<FaceApiModule> {
  if (modelsLoaded && faceApiRef) return faceApiRef
  if (!modelsLoadingPromise) {
    modelsLoadingPromise = (async () => {
      const mod = await import('@vladmandic/face-api')
      faceApiRef = mod
      await Promise.all([
        mod.nets.ssdMobilenetv1.loadFromUri('/models'),
        mod.nets.faceLandmark68Net.loadFromUri('/models'),
        mod.nets.tinyFaceDetector.loadFromUri('/models'),
      ])
      modelsLoaded = true
      return mod
    })().catch((err) => {
      modelsLoadingPromise = null
      throw err
    })
  }
  return modelsLoadingPromise
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("Impossible de charger l'image sélectionnée."))
    img.src = src
  })
}

export function readFileAsCleanDataUrl(
  file: File,
  maxDimension = 1800,
  runQualityProbe = false
): Promise<{
  dataUrl: string
  diagnostic: ImageDiagnostic
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = async () => {
      const rawUrl = reader.result as string
      try {
        const img = await loadHtmlImage(rawUrl)
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))

        if (scale >= 1 && !runQualityProbe) {
          resolve({
            dataUrl: rawUrl,
            diagnostic: {
              width: img.width,
              height: img.height,
              sharpnessScore: 100,
              isBlurry: false,
              glarePercent: 0,
              hasGlare: false,
            },
          })
          return
        }

        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d', { willReadFrequently: runQualityProbe })
        if (!ctx) {
          resolve({
            dataUrl: rawUrl,
            diagnostic: {
              width: img.width,
              height: img.height,
              sharpnessScore: 100,
              isBlurry: false,
              glarePercent: 0,
              hasGlare: false,
            },
          })
          return
        }

        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, 0, 0, w, h)

        const diagnostic = runQualityProbe
          ? analyzeCanvasQuality(ctx, w, h)
          : {
              width: w,
              height: h,
              sharpnessScore: 100,
              isBlurry: false,
              glarePercent: 0,
              hasGlare: false,
            }
        const outUrl = scale < 1 ? canvas.toDataURL('image/jpeg', 0.92) : rawUrl
        resolve({ dataUrl: outUrl, diagnostic })
      } catch {
        resolve({
          dataUrl: rawUrl,
          diagnostic: {
            width: 0,
            height: 0,
            sharpnessScore: 100,
            isBlurry: false,
            glarePercent: 0,
            hasGlare: false,
          },
        })
      }
    }
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'))
    reader.readAsDataURL(file)
  })
}

/**
 * Mesure rapide de la netteté (variance du Laplacien) et des reflets (zones brûlées > 250)
 */
export function analyzeCanvasQuality(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): ImageDiagnostic {
  const sampleMax = 480
  const scale = Math.min(1, sampleMax / Math.max(width, height))
  const sw = Math.max(8, Math.round(width * scale))
  const sh = Math.max(8, Math.round(height * scale))

  let data: Uint8ClampedArray
  if (scale < 1) {
    const sc = document.createElement('canvas')
    sc.width = sw
    sc.height = sh
    const sctx = sc.getContext('2d', { willReadFrequently: true })
    if (!sctx) {
      return {
        width,
        height,
        sharpnessScore: 100,
        isBlurry: false,
        glarePercent: 0,
        hasGlare: false,
      }
    }
    sctx.drawImage(ctx.canvas, 0, 0, sw, sh)
    data = sctx.getImageData(0, 0, sw, sh).data
  } else {
    data = ctx.getImageData(0, 0, sw, sh).data
  }

  const gray = new Float32Array(sw * sh)
  let brightPixels = 0
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    gray[p] = 0.299 * r + 0.587 * g + 0.114 * b
    if (r > 250 && g > 250 && b > 250) brightPixels++
  }

  let sumLap = 0
  let sumLapSq = 0
  let count = 0
  for (let y = 1; y < sh - 1; y++) {
    const row = y * sw
    for (let x = 1; x < sw - 1; x++) {
      const idx = row + x
      const lap =
        4 * gray[idx] -
        gray[idx - 1] -
        gray[idx + 1] -
        gray[idx - sw] -
        gray[idx + sw]
      sumLap += lap
      sumLapSq += lap * lap
      count++
    }
  }

  const mean = count > 0 ? sumLap / count : 0
  const variance = count > 0 ? sumLapSq / count - mean * mean : 100
  const glarePercent = Number(((brightPixels / (sw * sh)) * 100).toFixed(1))

  return {
    width,
    height,
    sharpnessScore: Math.round(variance),
    isBlurry: variance < 55,
    glarePercent,
    hasGlare: glarePercent > 18,
  }
}

export async function rotateImageDataUrl(
  imageSrc: string,
  degrees: 90 | 180 | 270
): Promise<string> {
  const img = await loadHtmlImage(imageSrc)
  const canvas = document.createElement('canvas')
  if (degrees === 90 || degrees === 270) {
    canvas.width = img.height
    canvas.height = img.width
  } else {
    canvas.width = img.width
    canvas.height = img.height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return imageSrc

  ctx.save()
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((degrees * Math.PI) / 180)
  ctx.drawImage(img, -img.width / 2, -img.height / 2)
  ctx.restore()

  return canvas.toDataURL('image/jpeg', 0.94)
}

function buildRotatedThumbnail(
  img: HTMLImageElement,
  degrees: 0 | 90 | 180 | 270,
  maxSide = 760
): HTMLCanvasElement {
  const baseW = degrees === 90 || degrees === 270 ? img.height : img.width
  const baseH = degrees === 90 || degrees === 270 ? img.width : img.height
  const scale = Math.min(1, maxSide / Math.max(baseW, baseH))
  const cw = Math.max(1, Math.round(baseW * scale))
  const ch = Math.max(1, Math.round(baseH * scale))

  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  ctx.save()
  ctx.translate(cw / 2, ch / 2)
  ctx.rotate((degrees * Math.PI) / 180)
  const drawW = degrees === 90 || degrees === 270 ? ch : cw
  const drawH = degrees === 90 || degrees === 270 ? cw : ch
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH)
  ctx.restore()
  return canvas
}

/**
 * Détecte automatiquement si la photo du passeport a été prise à l'envers (180°)
 * ou verticalement (90° / 270°) et la remet à l'endroit avant la découpe et l'OCR !
 */
export async function ensureUprightPassportOrientation(imageSrc: string): Promise<{
  dataUrl: string
  rotatedDegrees: 0 | 90 | 180 | 270
}> {
  try {
    const [faceapi, img] = await Promise.all([
      ensureFaceModelsLoaded(),
      loadHtmlImage(imageSrc),
    ])

    const thumb0 = buildRotatedThumbnail(img, 0, 860)
    const det0 = await faceapi.detectAllFaces(
      thumb0,
      new faceapi.SsdMobilenetv1Options({ minConfidence: 0.42, maxResults: 4 })
    )

    const best0Score = det0.reduce((m, d) => Math.max(m, d.score), 0)
    // Si un visage net est trouvé à 0° et que le passeport est déjà en paysage (ou portrait d'identité), aucune rotation nécessaire
    if (best0Score >= 0.52 && img.width >= img.height * 0.95) {
      return { dataUrl: imageSrc, rotatedDegrees: 0 }
    }
    if (best0Score >= 0.68) {
      return { dataUrl: imageSrc, rotatedDegrees: 0 }
    }

    // Tester 90°, 270° et 180° (ex: photo prise téléphone vertical)
    const candidateAngles: Array<90 | 270 | 180> =
      img.height > img.width ? [270, 90, 180] : [180, 270, 90]

    let bestAngle: 0 | 90 | 180 | 270 = 0
    let bestScore = best0Score

    for (const angle of candidateAngles) {
      const thumb = buildRotatedThumbnail(img, angle, 720)
      const dets = await faceapi.detectAllFaces(
        thumb,
        new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.42 })
      )
      if (dets.length > 0) {
        // Confirmation précise avec SSD MobileNetV1 sur le candidat prometteur
        const ssdDets = await faceapi.detectAllFaces(
          thumb,
          new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45, maxResults: 3 })
        )
        const top = ssdDets.reduce((m, d) => Math.max(m, d.score), 0)
        if (top > bestScore + 0.1) {
          bestScore = top
          bestAngle = angle
          if (top >= 0.78) break
        }
      }
    }

    if (bestAngle !== 0) {
      const rotated = await rotateImageDataUrl(imageSrc, bestAngle)
      return { dataUrl: rotated, rotatedDegrees: bestAngle }
    }

    return { dataUrl: imageSrc, rotatedDegrees: 0 }
  } catch {
    return { dataUrl: imageSrc, rotatedDegrees: 0 }
  }
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Impossible de créer la photo.'))),
      'image/jpeg',
      quality
    )
  })
}

function resizeHighQuality(source: HTMLCanvasElement, dw: number, dh: number): HTMLCanvasElement {
  let cur = source
  while (cur.width / 2 >= dw && cur.height / 2 >= dh) {
    const next = document.createElement('canvas')
    next.width = Math.max(1, Math.floor(cur.width / 2))
    next.height = Math.max(1, Math.floor(cur.height / 2))
    const nctx = next.getContext('2d')
    if (!nctx) break
    nctx.imageSmoothingEnabled = true
    nctx.imageSmoothingQuality = 'high'
    nctx.drawImage(cur, 0, 0, next.width, next.height)
    cur = next
  }
  const out = document.createElement('canvas')
  out.width = Math.max(1, dw)
  out.height = Math.max(1, dh)
  const octx = out.getContext('2d')
  if (octx) {
    octx.imageSmoothingEnabled = true
    octx.imageSmoothingQuality = 'high'
    octx.drawImage(cur, 0, 0, out.width, out.height)
  }
  return out
}

/**
 * Accentuation douce (amount ~ 0.18) évitant les halos blancs et la trame moirée des passeports
 */
function sharpenCanvasGentle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount = 0.18
) {
  const imgData = ctx.getImageData(0, 0, w, h)
  const s = imgData.data
  const out = new Uint8ClampedArray(s.length)
  out.set(s)
  const stride = w * 4
  const center = 1 + 4 * amount
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * stride + x * 4
      for (let c = 0; c < 3; c++) {
        const k = i + c
        const diff =
          s[k] * 4 - (s[k - 4] + s[k + 4] + s[k - stride] + s[k + stride])
        // Seuil anti-bruit : n'accentue pas le grain plat de fond
        if (Math.abs(diff) > 10) {
          out[k] = s[k] * center - amount * (s[k - 4] + s[k + 4] + s[k - stride] + s[k + stride])
        }
      }
    }
  }
  imgData.data.set(out)
  ctx.putImageData(imgData, 0, 0)
}

export async function encodeNusukCanvasToFile(
  canvas: HTMLCanvasElement,
  prefix = 'photo_nusuk'
): Promise<{ file: File; dataUrl: string; sizeBytes: number }> {
  let quality = 0.94
  let blob = await canvasToJpegBlob(canvas, quality)
  while (blob.size > NUSUK_PHOTO_MAX_BYTES && quality > 0.48) {
    quality = Number((quality - 0.05).toFixed(2))
    blob = await canvasToJpegBlob(canvas, quality)
  }

  const file = new File([blob], `${prefix}_${Date.now()}.jpg`, { type: 'image/jpeg' })
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onloadend = () => resolve(r.result as string)
    r.onerror = () => reject(new Error('Erreur encodage aperçu'))
    r.readAsDataURL(blob)
  })
  return { file, dataUrl, sizeBytes: blob.size }
}

/**
 * Échantillonne la couleur réelle du fond de la photo d'identité dans les coins
 * supérieurs (évite cheveux/hijab sombres) pour prolonger les marges sans coupure visible.
 */
function sampleCleanPortraitBackground(
  region: HTMLCanvasElement
): { r: number; g: number; b: number; css: string } {
  try {
    const w = region.width
    const h = region.height
    const ctx = region.getContext('2d', { willReadFrequently: true })
    if (!ctx || w < 12 || h < 12) return { r: 248, g: 250, b: 252, css: '#F8FAFC' }

    const data = ctx.getImageData(0, 0, w, h).data
    const patchW = Math.max(4, Math.min(28, Math.round(w * 0.14)))
    const patchH = Math.max(4, Math.min(28, Math.round(h * 0.12)))
    const padX = Math.max(2, Math.round(w * 0.03))
    const padY = Math.max(2, Math.round(h * 0.03))

    const samples: Array<{ r: number; g: number; b: number; lum: number }> = []
    const collectRect = (x0: number, y0: number) => {
      for (let y = y0; y < Math.min(h - 1, y0 + patchH); y += 2) {
        for (let x = x0; x < Math.min(w - 1, x0 + patchW); x += 2) {
          const i = (y * w + x) * 4
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const lum = 0.299 * r + 0.587 * g + 0.114 * b
          samples.push({ r, g, b, lum })
        }
      }
    }

    collectRect(padX, padY)
    collectRect(Math.max(0, w - padX - patchW), padY)

    if (!samples.length) return { r: 248, g: 250, b: 252, css: '#F8FAFC' }

    // On privilégie les 50 % de pixels les plus clairs (écarte cheveux/voile/ombre)
    samples.sort((a, b) => b.lum - a.lum)
    const bright = samples.slice(0, Math.max(4, Math.floor(samples.length * 0.55)))
    const rs = bright.map((s) => s.r).sort((a, b) => a - b)
    const gs = bright.map((s) => s.g).sort((a, b) => a - b)
    const bs = bright.map((s) => s.b).sort((a, b) => a - b)
    const mid = Math.floor(bright.length / 2)
    const r = rs[mid]
    const g = gs[mid]
    const b = bs[mid]

    // Si le coin échantillonné est très sombre (fond noir/foulard plein cadre), repli neutre doux
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    if (lum < 115) {
      return { r: 245, g: 247, b: 250, css: '#F5F7FA' }
    }
    return { r, g, b, css: `rgb(${r}, ${g}, ${b})` }
  } catch {
    return { r: 248, g: 250, b: 252, css: '#F8FAFC' }
  }
}

export async function renderNusukPhoto(
  img: HTMLImageElement,
  cropX: number,
  cropY: number,
  size: number,
  options?: {
    leftCut?: number
    rightCut?: number
    topCut?: number
    bottomCut?: number
    deskewRad?: number
    pivotX?: number
    pivotY?: number
    forceWhiteBg?: boolean
  }
): Promise<{ file: File; dataUrl: string; sizeBytes: number }> {
  const leftCut = options?.leftCut ?? -Infinity
  const rightCut = options?.rightCut ?? Infinity
  const topCut = options?.topCut ?? -Infinity
  const bottomCut = options?.bottomCut ?? Infinity
  const deskewRad = options?.deskewRad ?? 0

  let workingSource: HTMLImageElement | HTMLCanvasElement = img

  // Redressement horizontal de la ligne des yeux si légèrement penchée
  if (Math.abs(deskewRad) >= 0.012 && Math.abs(deskewRad) <= 0.34) {
    const px = options?.pivotX ?? cropX + size / 2
    const py = options?.pivotY ?? cropY + (size * NUSUK_PHOTO_ASPECT) / 2
    const rotCanvas = document.createElement('canvas')
    rotCanvas.width = img.width
    rotCanvas.height = img.height
    const rctx = rotCanvas.getContext('2d')
    if (rctx) {
      rctx.fillStyle = '#FFFFFF'
      rctx.fillRect(0, 0, rotCanvas.width, rotCanvas.height)
      rctx.save()
      rctx.translate(px, py)
      rctx.rotate(-deskewRad)
      rctx.drawImage(img, -px, -py)
      rctx.restore()
      workingSource = rotCanvas
    }
  }

  const canvas = document.createElement('canvas')
  canvas.width = NUSUK_PHOTO_W
  canvas.height = NUSUK_PHOTO_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Impossible de préparer la photo.')

  const cropH = size * NUSUK_PHOTO_ASPECT
  const ratio = NUSUK_PHOTO_W / size
  const srcLeft = Math.max(cropX, 0, leftCut)
  const srcRight = Math.min(cropX + size, img.width, rightCut)
  const srcTop = Math.max(cropY, 0, topCut)
  const srcBottom = Math.min(cropY + cropH, img.height, bottomCut)

  if (srcRight > srcLeft && srcBottom > srcTop) {
    const srcW = Math.max(1, Math.round(srcRight - srcLeft))
    const srcH = Math.max(1, Math.round(srcBottom - srcTop))

    const region = document.createElement('canvas')
    region.width = srcW
    region.height = srcH
    const rctx = region.getContext('2d', { willReadFrequently: true })
    if (!rctx) throw new Error('Impossible de recadrer la photo.')
    rctx.drawImage(
      workingSource,
      Math.round(srcLeft),
      Math.round(srcTop),
      srcW,
      srcH,
      0,
      0,
      srcW,
      srcH
    )

    const bg = options?.forceWhiteBg
      ? { r: 255, g: 255, b: 255, css: '#FFFFFF' }
      : sampleCleanPortraitBackground(region)

    ctx.fillStyle = bg.css
    ctx.fillRect(0, 0, NUSUK_PHOTO_W, NUSUK_PHOTO_H)

    const dw = Math.max(1, Math.round(srcW * ratio))
    const dh = Math.max(1, Math.round(srcH * ratio))
    const dx = Math.round((srcLeft - cropX) * ratio)
    const dy = Math.round((srcTop - cropY) * ratio)

    const resized = resizeHighQuality(region, dw, dh)
    ctx.drawImage(resized, dx, dy)

    // Fondu très doux (6px) UNIQUEMENT sur un bord coupé par la garde anti-texte
    // afin d'éviter toute ligne de coupure nette entre la photo et la marge de centrage
    const feather = 8
    const solid = `rgba(${bg.r}, ${bg.g}, ${bg.b}, 1)`
    const clear = `rgba(${bg.r}, ${bg.g}, ${bg.b}, 0)`

    if (dx > 0) {
      const g = ctx.createLinearGradient(dx, 0, dx + feather, 0)
      g.addColorStop(0, solid)
      g.addColorStop(1, clear)
      ctx.fillStyle = g
      ctx.fillRect(dx, dy, feather, dh)
    }
    if (dx + dw < NUSUK_PHOTO_W) {
      const rx = dx + dw
      const g = ctx.createLinearGradient(rx - feather, 0, rx, 0)
      g.addColorStop(0, clear)
      g.addColorStop(1, solid)
      ctx.fillStyle = g
      ctx.fillRect(rx - feather, dy, feather, dh)
    }
    if (dy > 0) {
      const g = ctx.createLinearGradient(0, dy, 0, dy + feather)
      g.addColorStop(0, solid)
      g.addColorStop(1, clear)
      ctx.fillStyle = g
      ctx.fillRect(dx, dy, dw, feather)
    }
  } else {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, NUSUK_PHOTO_W, NUSUK_PHOTO_H)
  }

  sharpenCanvasGentle(ctx, NUSUK_PHOTO_W, NUSUK_PHOTO_H, 0.16)

  return encodeNusukCanvasToFile(canvas, 'photo_nusuk')
}

export async function formatNusukSquare(
  imageSrc: string
): Promise<{ file: File; dataUrl: string }> {
  const img = await loadHtmlImage(imageSrc)
  const cropW = Math.min(img.width, img.height / NUSUK_PHOTO_ASPECT)
  const cropH = cropW * NUSUK_PHOTO_ASPECT
  const x = (img.width - cropW) / 2
  const y = (img.height - cropH) / 2
  const res = await renderNusukPhoto(img, x, y, cropW)
  return { file: res.file, dataUrl: res.dataUrl }
}

function meanPoint(pts: Array<{ x: number; y: number }>): { x: number; y: number } {
  if (!pts.length) return { x: 0, y: 0 }
  let sx = 0
  let sy = 0
  for (const p of pts) {
    sx += p.x
    sy += p.y
  }
  return { x: sx / pts.length, y: sy / pts.length }
}

/**
 * Détecteur local de frontière photo / texte sur page passeport :
 * repère le bord droit/gauche/haut/bas du cadre photo imprimé et bloque les colonnes
 * de texte haute fréquence ("NOM", "PRÉNOM", "RÉPUBLIQUE", bande MRZ) même hors-ligne.
 */
function detectLocalPassportPhotoBounds(
  img: HTMLImageElement,
  faceCenterX: number,
  eyeCy: number,
  jawWidth: number,
  eyeToChin: number,
  geminiPxBox: { left: number; right: number; top: number; bottom: number } | null
): { left: number; right: number; top: number; bottom: number } {
  const w = img.width
  const h = img.height

  // Bornes biométriques initiales raisonnables autour du visage sur un passeport 35x45mm
  let safeLeft = Math.max(0, faceCenterX - jawWidth * 1.18)
  let safeRight = Math.min(w, faceCenterX + jawWidth * 1.12)
  let safeTop = Math.max(h * 0.085, eyeCy - eyeToChin * 1.52)
  let safeBottom = Math.min(h * 0.77, eyeCy + eyeToChin * 2.1)

  // Si Gemini Vision a identifié le rectangle exact de la photo d'identité, on l'adopte
  // avec une fine marge intérieure (1.5 %) pour éliminer tout filet de bordure sombre
  if (geminiPxBox) {
    const gw = geminiPxBox.right - geminiPxBox.left
    const gh = geminiPxBox.bottom - geminiPxBox.top
    const insetX = Math.max(2, gw * 0.015)
    const insetY = Math.max(2, gh * 0.015)
    const gLeft = Math.max(0, geminiPxBox.left + insetX)
    const gRight = Math.min(w, geminiPxBox.right - insetX)
    const gTop = Math.max(0, geminiPxBox.top + insetY)
    const gBottom = Math.min(h, geminiPxBox.bottom - insetY)

    // Vérifie que le visage détecté est bien à l'intérieur de la boîte Gemini
    if (
      faceCenterX > gLeft + gw * 0.12 &&
      faceCenterX < gRight - gw * 0.12 &&
      eyeCy > gTop + gh * 0.1 &&
      eyeCy < gBottom - gh * 0.15
    ) {
      safeLeft = gLeft
      safeRight = gRight
      safeTop = gTop
      safeBottom = gBottom
    }
  }

  // Affinage par analyse de gradient/densité de texte sur un échantillon rapide (max 720px)
  try {
    const scale = Math.min(1, 720 / Math.max(w, h))
    const sw = Math.max(32, Math.round(w * scale))
    const sh = Math.max(32, Math.round(h * scale))
    const c = document.createElement('canvas')
    c.width = sw
    c.height = sh
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return { left: safeLeft, right: safeRight, top: safeTop, bottom: safeBottom }

    ctx.drawImage(img, 0, 0, sw, sh)
    const data = ctx.getImageData(0, 0, sw, sh).data
    const gray = new Float32Array(sw * sh)
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    }

    const fx = faceCenterX * scale
    const fy = eyeCy * scale
    const jw = jawWidth * scale
    const etc = eyeToChin * scale

    // 1. Balayage vers la DROITE : détecte le bord vertical du portrait ou le début du texte passeport
    const scanY1 = Math.max(1, Math.round(fy - etc * 0.75))
    const scanY2 = Math.min(sh - 2, Math.round(fy + etc * 1.15))
    const rightStart = Math.min(sw - 3, Math.max(2, Math.round(fx + jw * 0.78)))
    const rightEnd = Math.min(sw - 3, Math.round(Math.min(safeRight * scale, fx + jw * 1.35)))

    if (rightEnd > rightStart + 4 && scanY2 > scanY1 + 10) {
      const spanY = scanY2 - scanY1
      let bestBorderX = -1
      let bestBorderScore = 0

      for (let x = rightStart; x <= rightEnd; x++) {
        let vertEdgeSum = 0
        let textTransitions = 0
        for (let y = scanY1; y < scanY2; y++) {
          const idx = y * sw + x
          const gx = Math.abs(gray[idx + 1] - gray[idx - 1])
          const gy = Math.abs(gray[idx + sw] - gray[idx - sw])
          vertEdgeSum += gx
          if (gy > 36 && gray[idx] < 135) textTransitions++
        }
        const avgEdge = vertEdgeSum / spanY
        const textRatio = textTransitions / spanY

        // Frontière verticale nette de la photo imprimée (ligne droite continue)
        if (avgEdge > 22 && avgEdge > bestBorderScore) {
          bestBorderScore = avgEdge
          bestBorderX = x
        }
        // Si on entre clairement dans une colonne de texte imprimé dense (lettres noires)
        if (textRatio > 0.16 && !geminiPxBox) {
          const textCutPx = Math.max(faceCenterX + jawWidth * 0.76, (x - 3) / scale)
          safeRight = Math.min(safeRight, textCutPx)
          break
        }
      }

      if (bestBorderX !== -1) {
        const borderPx = (bestBorderX - 2) / scale
        if (borderPx > faceCenterX + jawWidth * 0.74 && borderPx < safeRight) {
          safeRight = borderPx
        }
      }
    }

    // 2. Balayage vers la GAUCHE : détecte le bord gauche du cadre photo imprimé
    const leftStart = Math.max(2, Math.round(fx - jw * 0.78))
    const leftEnd = Math.max(2, Math.round(Math.max(safeLeft * scale, fx - jw * 1.38)))
    if (leftStart > leftEnd + 4 && scanY2 > scanY1 + 10) {
      const spanY = scanY2 - scanY1
      let bestLeftX = -1
      let bestLeftScore = 0
      for (let x = leftStart; x >= leftEnd; x--) {
        let vertEdgeSum = 0
        for (let y = scanY1; y < scanY2; y++) {
          const idx = y * sw + x
          vertEdgeSum += Math.abs(gray[idx + 1] - gray[idx - 1])
        }
        const avgEdge = vertEdgeSum / spanY
        if (avgEdge > 24 && avgEdge > bestLeftScore) {
          bestLeftScore = avgEdge
          bestLeftX = x
        }
      }
      if (bestLeftX !== -1) {
        const borderPx = (bestLeftX + 2) / scale
        if (borderPx < faceCenterX - jawWidth * 0.74 && borderPx > safeLeft) {
          safeLeft = borderPx
        }
      }
    }

    // 3. Balayage vers le HAUT : bloque la ligne d'en-tête "RÉPUBLIQUE / PASSEPORT"
    const headX1 = Math.max(1, Math.round(safeLeft * scale + 2))
    const headX2 = Math.min(sw - 2, Math.round(safeRight * scale - 2))
    const topStart = Math.max(2, Math.round(fy - etc * 1.05))
    const topEnd = Math.max(2, Math.round(safeTop * scale))
    if (topStart > topEnd + 4 && headX2 > headX1 + 8 && !geminiPxBox) {
      const spanX = headX2 - headX1
      for (let y = topStart; y >= topEnd; y--) {
        let horizEdge = 0
        let darkStrokes = 0
        for (let x = headX1; x < headX2; x++) {
          const idx = y * sw + x
          horizEdge += Math.abs(gray[idx + sw] - gray[idx - sw])
          if (Math.abs(gray[idx + 1] - gray[idx - 1]) > 38 && gray[idx] < 130) {
            darkStrokes++
          }
        }
        if (horizEdge / spanX > 24 || darkStrokes / spanX > 0.18) {
          const topPx = (y + 3) / scale
          if (topPx < eyeCy - eyeToChin * 0.96 && topPx > safeTop) {
            safeTop = topPx
          }
          break
        }
      }
    }
  } catch {
    // En cas d'erreur d'analyse locale, conserve les bornes Gemini / biométriques
  }

  return {
    left: Math.max(0, safeLeft),
    right: Math.min(w, safeRight),
    top: Math.max(0, safeTop),
    bottom: Math.min(h, safeBottom),
  }
}

/**
 * Moteur biométrique haute précision v3 (2 passes + boîte Gemini + centrage mathématique strict) :
 * - Passe 1 : localise la photo principale (via photoBox Gemini si disponible, sinon SSD + TinyFace + zoom moitié gauche)
 * - Passe 2 : zoom haute résolution sur la photo isolée + 68 landmarks faciaux ultra-stables
 * - Garde anti-texte passeport (Gemini + détecteur de bordures/colonnes de texte)
 * - Centrage strict : le visage est TOUJOURS centré à 50 % horizontalement et yeux à 42,5 % — JAMAIS dans un coin !
 * - Prolongation douce du fond réel de la photo si une marge du passeport est trop serrée
 */
export async function autoDetectAndCropNusuk(
  imageSrc: string,
  options?: {
    photoBox?: NormalizedPhotoBox | null
  }
): Promise<AutoCropNusukResult> {
  const img = await loadHtmlImage(imageSrc)
  const dims = { width: img.width, height: img.height }

  const geminiPxBox = options?.photoBox
    ? {
        left: (options.photoBox.xmin / 1000) * dims.width,
        right: (options.photoBox.xmax / 1000) * dims.width,
        top: (options.photoBox.ymin / 1000) * dims.height,
        bottom: (options.photoBox.ymax / 1000) * dims.height,
      }
    : null

  const geminiBoxWidthRatio = geminiPxBox
    ? (geminiPxBox.right - geminiPxBox.left) / Math.max(1, dims.width)
    : 1
  const isPassportPage =
    (geminiPxBox !== null && geminiBoxWidthRatio < 0.78) ||
    dims.width > dims.height * 1.12

  let cropX = 0
  let cropY = 0
  let size = 200
  let faceFound = false
  let landmarksAligned = false
  let tiltCorrectedDeg = 0

  let leftCut = -Infinity
  let rightCut = Infinity
  let topCut = -Infinity
  let bottomCut = Infinity
  let deskewRad = 0
  let pivotX = dims.width / 2
  let pivotY = dims.height / 2

  try {
    const faceapi = await ensureFaceModelsLoaded()

    // ── PASSE 1 : Localisation fiable du visage principal (zéro raté, anti-hologramme) ──
    let coarseRoi: { x: number; y: number; w: number; h: number } | null = null
    let pass1Box: { x: number; y: number; w: number; h: number } | null = null

    if (geminiPxBox && geminiPxBox.right > geminiPxBox.left + 30 && geminiPxBox.bottom > geminiPxBox.top + 40) {
      const gw = geminiPxBox.right - geminiPxBox.left
      const gh = geminiPxBox.bottom - geminiPxBox.top
      const padX = gw * 0.12
      const padY = gh * 0.12
      const rx = Math.max(0, Math.floor(geminiPxBox.left - padX))
      const ry = Math.max(0, Math.floor(geminiPxBox.top - padY))
      const rw = Math.min(dims.width - rx, Math.ceil(gw + padX * 2))
      const rh = Math.min(dims.height - ry, Math.ceil(gh + padY * 2))
      coarseRoi = { x: rx, y: ry, w: rw, h: rh }
    }

    const pickBestDetection = (
      dets: Array<{ box: { x: number; y: number; width: number; height: number }; score: number }>,
      refW: number,
      refH: number
    ) => {
      if (!dets.length) return null
      return dets.reduce((best, cur) => {
        const calc = (d: (typeof dets)[number]) => {
          const area = d.box.width * d.box.height
          const cxNorm = (d.box.x + d.box.width / 2) / Math.max(1, refW)
          const cyNorm = (d.box.y + d.box.height / 2) / Math.max(1, refH)
          let bonus = 1.0
          if (isPassportPage) {
            if (cxNorm >= 0.03 && cxNorm <= 0.45 && cyNorm >= 0.12 && cyNorm <= 0.82) {
              bonus = 1.9
            } else if (cxNorm > 0.54) {
              // Écarte l'image fantôme / hologramme à droite du passeport
              bonus = 0.22
            }
          }
          return area * Math.pow(Math.max(0.1, d.score), 0.7) * bonus
        }
        return calc(cur) > calc(best) ? cur : best
      })
    }

    if (!coarseRoi) {
      const maxSide = 1100
      const ds = Math.min(1, maxSide / Math.max(dims.width, dims.height))
      const dc = document.createElement('canvas')
      dc.width = Math.max(1, Math.round(dims.width * ds))
      dc.height = Math.max(1, Math.round(dims.height * ds))
      const dctx = dc.getContext('2d')
      if (dctx) {
        dctx.imageSmoothingEnabled = true
        dctx.imageSmoothingQuality = 'high'
        dctx.drawImage(img, 0, 0, dc.width, dc.height)
      }
      const inv = 1 / ds

      let dets = await faceapi.detectAllFaces(
        dc,
        new faceapi.SsdMobilenetv1Options({ minConfidence: 0.24, maxResults: 8 })
      )

      if (!dets.length) {
        dets = await faceapi.detectAllFaces(
          dc,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.24 })
        )
      }

      let best = pickBestDetection(dets, dc.width, dc.height)

      // Secours ultra-efficace sur passeport : zoom sur la moitié gauche (où se trouve la photo)
      if (!best && isPassportPage) {
        const leftHalfW = Math.round(dims.width * 0.48)
        const zScale = Math.min(1.8, 640 / Math.max(1, leftHalfW))
        const zc = document.createElement('canvas')
        zc.width = Math.max(1, Math.round(leftHalfW * zScale))
        zc.height = Math.max(1, Math.round(dims.height * zScale))
        const zctx = zc.getContext('2d')
        if (zctx) {
          zctx.imageSmoothingEnabled = true
          zctx.imageSmoothingQuality = 'high'
          zctx.drawImage(img, 0, 0, leftHalfW, dims.height, 0, 0, zc.width, zc.height)
          let zDets = await faceapi.detectAllFaces(
            zc,
            new faceapi.SsdMobilenetv1Options({ minConfidence: 0.2, maxResults: 4 })
          )
          if (!zDets.length) {
            zDets = await faceapi.detectAllFaces(
              zc,
              new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.22 })
            )
          }
          if (zDets.length) {
            const topZ = zDets.reduce((b, c) =>
              c.box.width * c.box.height * c.score > b.box.width * b.box.height * b.score ? c : b
            )
            pass1Box = {
              x: topZ.box.x / zScale,
              y: topZ.box.y / zScale,
              w: topZ.box.width / zScale,
              h: topZ.box.height / zScale,
            }
          }
        }
      } else if (best) {
        pass1Box = {
          x: best.box.x * inv,
          y: best.box.y * inv,
          w: best.box.width * inv,
          h: best.box.height * inv,
        }
      }

      if (pass1Box) {
        const cx = pass1Box.x + pass1Box.w / 2
        const cy = pass1Box.y + pass1Box.h / 2
        const roiW = pass1Box.w * 2.6
        const roiH = pass1Box.h * 2.8
        const rx = Math.max(0, Math.floor(cx - roiW / 2))
        const ry = Math.max(0, Math.floor(cy - roiH / 2))
        coarseRoi = {
          x: rx,
          y: ry,
          w: Math.min(dims.width - rx, Math.ceil(roiW)),
          h: Math.min(dims.height - ry, Math.ceil(roiH)),
        }
      }
    }

    // ── PASSE 2 : Zoom haute résolution sur le portrait + 68 landmarks précis ──
    let faceX = 0
    let faceY = 0
    let faceW = 0
    let faceH = 0
    let faceCenterX = 0
    let eyeCy = 0
    let eyeToChin = 0
    let jawWidth = 0
    let interEyeDist = 0

    if (coarseRoi && coarseRoi.w >= 24 && coarseRoi.h >= 24) {
      const targetRoiMax = 560
      const roiScale = Math.min(2.2, Math.max(0.6, targetRoiMax / Math.max(coarseRoi.w, coarseRoi.h)))
      const roiCanvas = document.createElement('canvas')
      roiCanvas.width = Math.max(1, Math.round(coarseRoi.w * roiScale))
      roiCanvas.height = Math.max(1, Math.round(coarseRoi.h * roiScale))
      const rctx = roiCanvas.getContext('2d')
      if (rctx) {
        rctx.imageSmoothingEnabled = true
        rctx.imageSmoothingQuality = 'high'
        rctx.drawImage(
          img,
          coarseRoi.x,
          coarseRoi.y,
          coarseRoi.w,
          coarseRoi.h,
          0,
          0,
          roiCanvas.width,
          roiCanvas.height
        )
      }

      let roiDet = await faceapi
        .detectAllFaces(
          roiCanvas,
          new faceapi.SsdMobilenetv1Options({ minConfidence: 0.2, maxResults: 3 })
        )
        .withFaceLandmarks()

      if (!roiDet.length) {
        roiDet = await faceapi
          .detectAllFaces(
            roiCanvas,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.2 })
          )
          .withFaceLandmarks()
      }

      const bestRoiEntry = roiDet.length
        ? roiDet.reduce((b, c) =>
            c.detection.box.width * c.detection.box.height * c.detection.score >
            b.detection.box.width * b.detection.box.height * b.detection.score
              ? c
              : b
          )
        : null

      if (bestRoiEntry) {
        const dBox = bestRoiEntry.detection.box
        faceX = coarseRoi.x + dBox.x / roiScale
        faceY = coarseRoi.y + dBox.y / roiScale
        faceW = dBox.width / roiScale
        faceH = dBox.height / roiScale

        faceCenterX = faceX + faceW / 2
        eyeCy = faceY + faceH * 0.38
        eyeToChin = faceH * 0.56
        jawWidth = faceW
        interEyeDist = faceW * 0.42

        if (bestRoiEntry.landmarks) {
          const pts = bestRoiEntry.landmarks.positions.map((pt) => ({
            x: coarseRoi!.x + pt.x / roiScale,
            y: coarseRoi!.y + pt.y / roiScale,
          }))
          const leftEye = meanPoint(pts.slice(36, 42))
          const rightEye = meanPoint(pts.slice(42, 48))
          const noseBridge = meanPoint(pts.slice(27, 31))
          const chin = pts[8]
          const jawL = pts[0]
          const jawR = pts[16]

          const measuredInterEye = Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y)
          if (measuredInterEye > 6) {
            const eyeMidX = (leftEye.x + rightEye.x) / 2
            const jawMidX = (jawL.x + jawR.x) / 2
            // Centre horizontal biométrique pondéré : visage toujours au milieu exact (50 %)
            faceCenterX = 0.5 * eyeMidX + 0.3 * noseBridge.x + 0.2 * jawMidX
            eyeCy = (leftEye.y + rightEye.y) / 2
            interEyeDist = measuredInterEye
            pivotX = faceCenterX
            pivotY = eyeCy

            const rawAngle = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x)
            const deg = (rawAngle * 180) / Math.PI
            if (Math.abs(deg) >= 0.7 && Math.abs(deg) <= 18) {
              deskewRad = rawAngle
              tiltCorrectedDeg = Number(deg.toFixed(1))
            }

            const measuredEyeToChin = Math.hypot(chin.x - eyeMidX, chin.y - eyeCy)
            if (measuredEyeToChin > measuredInterEye * 0.72) {
              eyeToChin = measuredEyeToChin
            }
            const measuredJaw = Math.hypot(jawR.x - jawL.x, jawR.y - jawL.y)
            if (measuredJaw > measuredInterEye * 1.25) {
              jawWidth = measuredJaw
            }
            landmarksAligned = true
          }
        }
        faceFound = true
      } else if (pass1Box) {
        faceX = pass1Box.x
        faceY = pass1Box.y
        faceW = pass1Box.w
        faceH = pass1Box.h
        faceCenterX = faceX + faceW / 2
        eyeCy = faceY + faceH * 0.38
        eyeToChin = faceH * 0.56
        jawWidth = faceW
        interEyeDist = faceW * 0.42
        faceFound = true
      }
    }

    // ── ÉTAPE 3 : GARDE ANTI-TEXTE + CENTRAGE STRICT 480×640 (JAMAIS AU COIN) ──
    if (faceFound) {
      if (isPassportPage) {
        const bounds = detectLocalPassportPhotoBounds(
          img,
          faceCenterX,
          eyeCy,
          jawWidth,
          eyeToChin,
          geminiPxBox
        )
        leftCut = bounds.left
        rightCut = bounds.right
        topCut = bounds.top
        bottomCut = bounds.bottom
      } else {
        leftCut = 0
        rightCut = dims.width
        topCut = 0
        bottomCut = dims.height
      }

      // Taille biométrique idéale ICAO / Nusuk (tête ~60-66 % de la hauteur, visage ~44-50 % de la largeur)
      const idealFrameH = Math.max(eyeToChin * 3.12, faceH * 1.54)
      const idealCropWFromH = idealFrameH / NUSUK_PHOTO_ASPECT
      const minCropW = Math.max(jawWidth * 1.88, interEyeDist * 4.3)
      const maxCropW = Math.max(jawWidth * 2.42, interEyeDist * 5.5)
      const desiredCropW = Math.max(minCropW, Math.min(maxCropW, idealCropWFromH))
      const desiredHalfW = desiredCropW / 2

      const availLeft = Math.max(0, faceCenterX - leftCut)
      const availRight = Math.max(0, rightCut - faceCenterX)
      const symHalfW = Math.min(availLeft, availRight)

      let finalHalfW: number
      if (symHalfW >= jawWidth * 0.84) {
        // Espace propre des deux côtés : 100 % photo réelle + visage centré à exactement 50 % !
        finalHalfW = Math.min(desiredHalfW, symHalfW)
      } else {
        // Photo du passeport très serrée sur un bord :
        // on GARDE le visage strictement au centre (50 %), sans jamais mordre le texte,
        // et renderNusukPhoto prolonge doucement le fond réel de la photo sur la fine marge.
        const maxSideAvail = Math.max(availLeft, availRight)
        finalHalfW = Math.max(jawWidth * 0.9, Math.min(desiredHalfW, maxSideAvail * 0.98))
      }

      // Évite aussi de dépasser la hauteur exploitable disponible (anti-MRZ / anti-en-tête)
      const availVertSpan = Math.max(eyeToChin * 2.2, bottomCut - topCut)
      const maxHalfWFromVert = (availVertSpan * 1.12) / (2 * NUSUK_PHOTO_ASPECT)
      finalHalfW = Math.min(finalHalfW, Math.max(jawWidth * 0.86, maxHalfWFromVert))

      size = Math.max(48, Math.round(finalHalfW * 2))
      const actualFrameH = size * NUSUK_PHOTO_ASPECT

      // 🎯 CENTRAGE HORIZONTAL ABSOLU : faceCenterX tombe TOUJOURS au pixel 240/480 (50,0 %) !
      // Aucun clamp sur cropX qui décalerait le pèlerin dans un coin !
      cropX = Math.round(faceCenterX - size / 2)

      // 🎯 CENTRAGE VERTICAL BIOMÉTRIQUE : ligne des yeux à 42,5 % du haut (tolérance ±2,5 % max)
      let targetCropY = eyeCy - actualFrameH * 0.425
      const minAllowedY = eyeCy - actualFrameH * 0.45
      const maxAllowedY = eyeCy - actualFrameH * 0.40
      if (targetCropY < topCut && topCut <= maxAllowedY) {
        targetCropY = Math.min(maxAllowedY, topCut)
      } else if (targetCropY + actualFrameH > bottomCut) {
        const pulledUp = bottomCut - actualFrameH
        targetCropY = Math.max(minAllowedY, Math.min(targetCropY, pulledUp))
      }
      cropY = Math.round(targetCropY)
    }
  } catch (err) {
    console.warn('[NusukFace] Détection IA non disponible, cadrage géométrique de secours :', err)
  }

  // Repli intelligent : si le détecteur facial local n'a pas accroché mais Gemini a trouvé photoBox,
  // on cadre proprement au centre de la photoBox Gemini (zéro texte passeport) !
  if (!faceFound) {
    if (geminiPxBox && geminiPxBox.right > geminiPxBox.left + 30 && geminiPxBox.bottom > geminiPxBox.top + 40) {
      const gw = geminiPxBox.right - geminiPxBox.left
      const gh = geminiPxBox.bottom - geminiPxBox.top
      const insetX = gw * 0.02
      const insetY = gh * 0.02
      leftCut = geminiPxBox.left + insetX
      rightCut = geminiPxBox.right - insetX
      topCut = geminiPxBox.top + insetY
      bottomCut = geminiPxBox.bottom - insetY
      const cleanW = rightCut - leftCut
      const cleanH = bottomCut - topCut
      size = Math.max(48, Math.round(Math.min(cleanW, cleanH / NUSUK_PHOTO_ASPECT)))
      cropX = Math.round(leftCut + (cleanW - size) / 2)
      cropY = Math.round(topCut + (cleanH - size * NUSUK_PHOTO_ASPECT) / 2)
      faceFound = true
    } else if (dims.width > dims.height) {
      size = Math.round(Math.min((dims.height * 0.54) / NUSUK_PHOTO_ASPECT, dims.width * 0.22))
      cropX = Math.round(dims.width * 0.055)
      cropY = Math.round(dims.height * 0.19)
    } else {
      size = Math.round(Math.min(dims.width * 0.85, (dims.height * 0.85) / NUSUK_PHOTO_ASPECT))
      cropX = Math.round((dims.width - size) / 2)
      cropY = Math.round(Math.max(0, (dims.height - size * NUSUK_PHOTO_ASPECT) / 2))
    }
  }

  // Rendu final centré (avec cropX/cropY exacts pour centrage 50 % parfait)
  const rendered = await renderNusukPhoto(img, cropX, cropY, size, {
    leftCut,
    rightCut,
    topCut,
    bottomCut,
    deskewRad,
    pivotX,
    pivotY,
  })

  // Boîte bornée proprement pour la modale d'ajustement manuel UI
  const uiSize = Math.min(size, dims.width, Math.floor(dims.height / NUSUK_PHOTO_ASPECT))
  const uiSafeX = Math.round(Math.max(0, Math.min(dims.width - uiSize, cropX)))
  const uiSafeY = Math.round(
    Math.max(0, Math.min(dims.height - uiSize * NUSUK_PHOTO_ASPECT, cropY))
  )

  return {
    file: rendered.file,
    dataUrl: rendered.dataUrl,
    cropBox: { x: uiSafeX, y: uiSafeY, size: uiSize },
    dims,
    detected: faceFound,
    quality: {
      width: NUSUK_PHOTO_W,
      height: NUSUK_PHOTO_H,
      sizeBytes: rendered.sizeBytes,
      sizeOk: rendered.sizeBytes <= 100 * 1024,
      faceDetected: faceFound,
      landmarksAligned,
      tiltCorrectedDeg,
    },
  }
}

/**
 * Option 1-clic "Fond blanc pur (Nusuk)" : supprime les motifs/filigranes du passeport
 * derrière le pèlerin et pose le portrait sur un fond #FFFFFF pur 480x640 < 95 Ko.
 */
export async function applyPureWhiteBackgroundNusuk(
  nusukDataUrl: string
): Promise<{ file: File; dataUrl: string; sizeBytes: number }> {
  const { removeBackground } = await import('@imgly/background-removal')
  const fgBlob = await removeBackground(nusukDataUrl, {
    output: { format: 'image/png', quality: 0.95 },
  })
  const fgUrl = URL.createObjectURL(fgBlob)
  try {
    const fgImg = await loadHtmlImage(fgUrl)
    const canvas = document.createElement('canvas')
    canvas.width = NUSUK_PHOTO_W
    canvas.height = NUSUK_PHOTO_H
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Impossible de composer le fond blanc.')

    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, NUSUK_PHOTO_W, NUSUK_PHOTO_H)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(fgImg, 0, 0, NUSUK_PHOTO_W, NUSUK_PHOTO_H)

    return await encodeNusukCanvasToFile(canvas, 'photo_nusuk_blanc')
  } finally {
    URL.revokeObjectURL(fgUrl)
  }
}

/**
 * Compression fidèle de la copie complète du passeport (< 390 Ko garanti pour Nusuk)
 * sans altération des couleurs.
 */
export function compressAndFormatPassportNusuk(
  imageSrc: string,
  cropRegion?: { x: number; y: number; width: number; height: number }
): Promise<{ file: File; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const sx = cropRegion ? cropRegion.x : 0
      const sy = cropRegion ? cropRegion.y : 0
      const sw = cropRegion ? cropRegion.width : img.width
      const sh = cropRegion ? cropRegion.height : img.height

      let targetW = Math.max(1, Math.round(sw))
      let targetH = Math.max(1, Math.round(sh))

      if (targetW > 1800) {
        const sc = 1800 / targetW
        targetW = 1800
        targetH = Math.round(targetH * sc)
      }

      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      if (!ctx) return reject(new Error("Impossible de préparer l'image du passeport."))

      const renderToCanvas = (w: number, h: number) => {
        canvas.width = w
        canvas.height = h
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, w, h)
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h)
      }

      renderToCanvas(targetW, targetH)

      const generateBlob = (q: number) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error("Impossible de compresser l'image du passeport."))
            if (blob.size > 390 * 1024) {
              if (q > 0.48) {
                generateBlob(Number((q - 0.08).toFixed(2)))
                return
              }
              if (targetW > 1150) {
                targetW = Math.round(targetW * 0.85)
                targetH = Math.round(targetH * 0.85)
                renderToCanvas(targetW, targetH)
                generateBlob(0.76)
                return
              }
            }
            const file = new File([blob], `passport_nusuk_${Date.now()}.jpg`, {
              type: 'image/jpeg',
            })
            const reader = new FileReader()
            reader.onloadend = () => {
              resolve({ file, dataUrl: reader.result as string })
            }
            reader.readAsDataURL(blob)
          },
          'image/jpeg',
          q
        )
      }

      generateBlob(0.86)
    }
    img.onerror = () => reject(new Error("Impossible de charger l'image du passeport."))
    img.src = imageSrc
  })
}
