'use client'

import { useEffect, useRef } from 'react'

type OverlayEntry = {
  id: number
  close: () => void
}

let nextId = 1
const overlayStack: OverlayEntry[] = []

/**
 * Enregistre un overlay (tiroir, modale, feuille basse) pour que le bouton
 * Retour matériel Android le ferme en priorité avant de quitter la page.
 */
export function registerBackOverlay(close: () => void): () => void {
  const id = nextId++
  overlayStack.push({ id, close })
  return () => {
    const idx = overlayStack.findIndex((entry) => entry.id === id)
    if (idx >= 0) overlayStack.splice(idx, 1)
  }
}

/**
 * Ferme l'overlay le plus récent (LIFO). Retourne true si un overlay a été fermé.
 */
export function popTopBackOverlay(): boolean {
  const top = overlayStack[overlayStack.length - 1]
  if (!top) return false
  try {
    top.close()
    return true
  } catch {
    return false
  }
}

export function hasOpenBackOverlay(): boolean {
  return overlayStack.length > 0
}

/**
 * Hook pratique pour enregistrer automatiquement un modal/drawer ouvert.
 */
export function useRegisterBackOverlay(isOpen: boolean, onClose: () => void): void {
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!isOpen) return
    return registerBackOverlay(() => closeRef.current())
  }, [isOpen])
}
