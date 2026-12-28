'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Download, Loader2, RotateCcw, Share2, ZoomIn, ZoomOut } from 'lucide-react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { hapticTap } from '@/lib/nativeHaptics'

interface NativePdfCanvasViewerProps {
  blob: Blob
  fileName: string
  onShare?: () => void
  onSaveToDevice?: () => void
}

const ZOOM_LEVELS = [0.75, 1, 1.25, 1.5, 2]

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  containerWidth,
  zoom,
  onVisible,
}: {
  pdfDoc: PDFDocumentProxy
  pageNumber: number
  containerWidth: number
  zoom: number
  onVisible: (pageNumber: number) => void
}) {
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [inView, setInView] = useState(pageNumber <= 2)
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: Math.max(260, containerWidth),
    height: Math.round(Math.max(260, containerWidth) * 1.414),
  })
  const [rendered, setRendered] = useState(false)

  // Lazy-mount des pages proches du viewport pour préserver la RAM mobile (iOS/Android)
  useEffect(() => {
    const el = wrapperRef.current
    if (!el) return

    const loadObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true)
        }
      },
      { rootMargin: '700px 0px' }
    )
    loadObserver.observe(el)

    const activeObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && entries[0].intersectionRatio >= 0.35) {
          onVisible(pageNumber)
        }
      },
      { threshold: [0.35, 0.6] }
    )
    activeObserver.observe(el)

    return () => {
      loadObserver.disconnect()
      activeObserver.disconnect()
    }
  }, [onVisible, pageNumber])

  useEffect(() => {
    if (!inView || containerWidth <= 0) return

    let cancelled = false
    let renderTask: { cancel?: () => void; promise: Promise<void> } | null = null

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNumber)
        if (cancelled) return

        const baseViewport = page.getViewport({ scale: 1 })
        const fitWidth = Math.max(240, containerWidth)
        const cssScale = (fitWidth / baseViewport.width) * zoom
        const cssViewport = page.getViewport({ scale: cssScale })

        setDimensions({
          width: Math.round(cssViewport.width),
          height: Math.round(cssViewport.height),
        })

        const canvas = canvasRef.current
        if (!canvas || cancelled) return

        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const renderViewport = page.getViewport({ scale: cssScale * dpr })

        canvas.width = Math.max(1, Math.floor(renderViewport.width))
        canvas.height = Math.max(1, Math.floor(renderViewport.height))
        canvas.style.width = `${Math.round(cssViewport.width)}px`
        canvas.style.height = `${Math.round(cssViewport.height)}px`

        const ctx = canvas.getContext('2d', { alpha: false })
        if (!ctx) return

        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)

        renderTask = page.render({
          canvasContext: ctx,
          canvas,
          viewport: renderViewport,
        }) as unknown as { cancel?: () => void; promise: Promise<void> }

        await renderTask.promise
        if (!cancelled) {
          setRendered(true)
        }
      } catch (err) {
        const name = (err as { name?: string })?.name || ''
        if (name !== 'RenderingCancelledException') {
          // Ignore silencieux si annulé lors d'un zoom ou changement de taille
        }
      }
    }

    void renderPage()

    return () => {
      cancelled = true
      try {
        renderTask?.cancel?.()
      } catch {}
    }
  }, [pdfDoc, pageNumber, containerWidth, zoom, inView])

  return (
    <div
      ref={wrapperRef}
      style={{ width: dimensions.width, minHeight: dimensions.height }}
      className="relative mx-auto bg-white rounded-lg shadow-md overflow-hidden shrink-0"
    >
      <canvas ref={canvasRef} className="block bg-white" />
      {!rendered && (
        <div className="absolute inset-0 flex items-center justify-center bg-white">
          <Loader2 size={20} className="animate-spin text-slate-400" />
        </div>
      )}
    </div>
  )
}

/**
 * Visionneuse PDF 100 % native dans l'application (Canvas HD via pdfjs-dist).
 * Fonctionne hors-ligne en PWA iOS Safari, Android Chrome PWA et PC sans jamais ouvrir Chrome.
 */
export default function NativePdfCanvasViewer({
  blob,
  fileName,
  onShare,
  onSaveToDevice,
}: NativePdfCanvasViewerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null)
  const [numPages, setNumPages] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [zoomIndex, setZoomIndex] = useState(1) // 100 %
  const [containerWidth, setContainerWidth] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const zoom = ZOOM_LEVELS[zoomIndex] ?? 1

  // Mesure responsive de la largeur utile du lecteur
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return

    const updateWidth = () => {
      const padding = window.innerWidth < 640 ? 20 : 48
      const usable = Math.min(Math.max(260, el.clientWidth - padding), 900)
      setContainerWidth(usable)
    }

    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Chargement du PDF depuis le Blob en mémoire (avec worker local hors-ligne)
  useEffect(() => {
    let cancelled = false
    let activeTask: { destroy: () => Promise<void> } | null = null

    async function loadPdf() {
      setLoading(true)
      setError(null)
      setCurrentPage(1)
      try {
        const pdfjs = await import('pdfjs-dist')
        if (!pdfjs.GlobalWorkerOptions.workerSrc) {
          pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
        }

        const buffer = await blob.arrayBuffer()
        if (cancelled) return

        const task = pdfjs.getDocument({
          data: new Uint8Array(buffer),
          useSystemFonts: true,
        })
        activeTask = task

        const doc = await task.promise
        if (cancelled) {
          void task.destroy()
          return
        }

        setPdfDoc(doc)
        setNumPages(doc.numPages)
        setLoading(false)
      } catch (err) {
        if (!cancelled) {
          console.error('NativePdfCanvasViewer error:', err)
          setError("Impossible d'afficher l'aperçu PDF sur cet appareil.")
          setLoading(false)
        }
      }
    }

    void loadPdf()

    return () => {
      cancelled = true
      if (activeTask) {
        void activeTask.destroy().catch(() => {})
      }
    }
  }, [blob])

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-300 px-6">
        <Loader2 size={26} className="animate-spin text-blue-400" />
        <p className="text-xs font-semibold text-slate-300 text-center">
          Ouverture du document PDF…
        </p>
      </div>
    )
  }

  if (error || !pdfDoc) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
        <AlertCircle size={32} className="text-rose-400" strokeWidth={1.6} />
        <div className="space-y-1 max-w-xs">
          <p className="text-sm font-bold text-white">{fileName}</p>
          <p className="text-xs text-slate-400 leading-relaxed">
            {error || 'Aperçu indisponible.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 pt-1">
          {onShare && (
            <button
              type="button"
              onClick={onShare}
              className="h-10 px-4 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
            >
              <Share2 size={15} />
              <span>Partager</span>
            </button>
          )}
          {onSaveToDevice && (
            <button
              type="button"
              onClick={onSaveToDevice}
              className="h-10 px-4 rounded-xl bg-white/10 text-white text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
            >
              <Download size={15} />
              <span>Enregistrer</span>
            </button>
          )}
        </div>
      </div>
    )
  }

  const pages = Array.from({ length: numPages }, (_, i) => i + 1)

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      <div
        ref={scrollRef}
        className="flex-1 overflow-auto overscroll-contain px-2.5 sm:px-6 pt-3 pb-24"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        <div className="flex flex-col items-center gap-3 min-w-max mx-auto">
          {pages.map((pageNumber) => (
            <PdfPageCanvas
              key={`${pageNumber}`}
              pdfDoc={pdfDoc}
              pageNumber={pageNumber}
              containerWidth={containerWidth}
              zoom={zoom}
              onVisible={setCurrentPage}
            />
          ))}
        </div>
      </div>

      {/* Barre flottante discrète de pagination & zoom */}
      <div
        className="pointer-events-none fixed left-0 right-0 bottom-0 flex justify-center z-20"
        style={{ paddingBottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
      >
        <div className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/90 backdrop-blur-md border border-white/12 text-white shadow-xl">
          <span className="text-[11px] font-semibold tabular-nums px-2 text-slate-200">
            Page {currentPage} / {numPages}
          </span>

          <span className="w-px h-4 bg-white/15" />

          <button
            type="button"
            disabled={zoomIndex <= 0}
            onClick={() => {
              hapticTap()
              setZoomIndex((i) => Math.max(0, i - 1))
            }}
            aria-label="Zoom arrière"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-200 hover:bg-white/10 disabled:opacity-35 active:scale-90 transition cursor-pointer"
          >
            <ZoomOut size={15} />
          </button>

          <button
            type="button"
            onClick={() => {
              hapticTap()
              setZoomIndex(1)
            }}
            aria-label="Réinitialiser le zoom"
            className="min-w-[42px] text-[11px] font-semibold tabular-nums text-center text-slate-200 hover:text-white cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>

          <button
            type="button"
            disabled={zoomIndex >= ZOOM_LEVELS.length - 1}
            onClick={() => {
              hapticTap()
              setZoomIndex((i) => Math.min(ZOOM_LEVELS.length - 1, i + 1))
            }}
            aria-label="Zoom avant"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-200 hover:bg-white/10 disabled:opacity-35 active:scale-90 transition cursor-pointer"
          >
            <ZoomIn size={15} />
          </button>

          {zoomIndex !== 1 && (
            <button
              type="button"
              onClick={() => {
                hapticTap()
                setZoomIndex(1)
              }}
              aria-label="Ajuster à l'écran"
              className="w-7 h-7 rounded-full flex items-center justify-center text-slate-300 hover:bg-white/10 active:scale-90 transition cursor-pointer"
            >
              <RotateCcw size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
