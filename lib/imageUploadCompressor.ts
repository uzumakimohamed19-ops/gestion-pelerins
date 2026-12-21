'use client'

export interface ImageCompressionOptions {
  /** Taille max en pixels du côté le plus long (défaut : 1800px, largement net pour scans/reçus) */
  maxDimension?: number
  /** Seuil en octets au-dessous duquel on ne recompresse pas (défaut : 320 Ko) */
  minBytesToCompress?: number
  /** Qualité JPEG 0..1 (défaut : 0.82) */
  quality?: number
}

/**
 * Compresse automatiquement côté client les photos/scans lourds (ex: 48–200 MP, 4–12 Mo)
 * avant upload vers Supabase Storage (upload 3 à 5× plus rapide en 3G/4G).
 * Laisse intacts les PDF, les petits fichiers (< 320 Ko) et les photos Nusuk 480×640 déjà optimisées.
 */
export async function compressImageForUpload(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<File> {
  const {
    maxDimension = 1800,
    minBytesToCompress = 320 * 1024,
    quality = 0.82,
  } = options

  if (typeof window === 'undefined') return file
  if (!file.type || !file.type.startsWith('image/')) return file
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file
  if (file.size <= minBytesToCompress) return file

  try {
    const objectUrl = URL.createObjectURL(file)
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => resolve(null)
      el.src = objectUrl
    })
    URL.revokeObjectURL(objectUrl)

    if (!img || !img.naturalWidth || !img.naturalHeight) return file

    // Respecter strictement les photos Nusuk 480×640 déjà recadrées
    if (img.naturalWidth === 480 && img.naturalHeight === 640 && file.size <= 450 * 1024) {
      return file
    }

    const longest = Math.max(img.naturalWidth, img.naturalHeight)
    const scale = longest > maxDimension ? maxDimension / longest : 1
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale))
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    )

    if (!blob || blob.size >= file.size * 0.95) {
      return file
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'document'
    return new File([blob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    })
  } catch {
    return file
  }
}
