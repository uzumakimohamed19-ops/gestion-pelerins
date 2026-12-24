'use client'

const RECENT_KEY = 'ap_recent_pilgrims_v1'
const MAX_RECENT = 5

export interface RecentPilgrimEntry {
  id: string
  prenom: string
  nom_complet: string
  num_passeport?: string | null
  telephone_pelerin?: string | null
  photo_url?: string | null
  viewedAt: number
}

export function recordRecentPilgrim(entry: Omit<RecentPilgrimEntry, 'viewedAt'>): void {
  if (typeof window === 'undefined' || !entry.id) return
  try {
    const current = getRecentPilgrims()
    const filtered = current.filter((item) => String(item.id) !== String(entry.id))
    const next: RecentPilgrimEntry[] = [
      { ...entry, id: String(entry.id), viewedAt: Date.now() },
      ...filtered,
    ].slice(0, MAX_RECENT)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // ignore storage quota errors
  }
}

export function getRecentPilgrims(): RecentPilgrimEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((x) => x && x.id).slice(0, MAX_RECENT)
  } catch {
    return []
  }
}
