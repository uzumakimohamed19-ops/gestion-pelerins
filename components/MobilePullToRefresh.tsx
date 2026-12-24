'use client'

interface MobilePullToRefreshProps {
  onRefresh?: () => Promise<void> | void
  label?: string
  disabled?: boolean
}

/**
 * Désactivé volontairement : PowerSync synchronise déjà SQLite en temps réel
 * en arrière-plan, et le pull-to-refresh entrait en conflit avec le geste natif
 * de fermeture des tiroirs par balayage vers le bas sur mobile/PWA.
 */
export default function MobilePullToRefresh(_props: MobilePullToRefreshProps) {
  return null
}
