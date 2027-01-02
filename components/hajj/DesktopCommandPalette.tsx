'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@powersync/react'
import {
  Search,
  X,
  ArrowRight,
  CornerDownLeft,
  Phone,
} from 'lucide-react'
import {
  KaabaDashboardIcon,
  PilgrimsGroupIcon,
  PassportAddIcon,
  MedinaHotelIcon,
  VisaPassportOpenIcon,
  QiblaCompassStatsIcon,
  CampaignCompareIcon,
  TreasuryLedgerIcon,
  FlightTransferIcon,
  SettingsCompassIcon,
  MihrabLockIcon,
} from '@/components/icons/HajjNavIcons'
import { useWorkProfile } from '@/lib/ProfileContext'
import { useYear } from '@/lib/YearContext'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { getPassportPublicUrl } from '@/lib/hajjPassport'
import { formatHajjMoney, normalizeHajjCurrency } from '@/lib/hajjCurrency'
import { getRecentPilgrims } from '@/lib/recentPilgrims'
import { getHajjAmountsVisible, setHajjAmountsVisible } from '@/lib/hajjAmountPrivacy'
import { nativeToast } from '@/lib/nativeFeedback'

export function openDesktopCommandPalette() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('agencepro:open-command-palette'))
  }
}

type CommandItem =
  | {
      kind: 'pelerin'
      id: string
      label: string
      sub: string
      href: string
      photoUrl: string | null
      initials: string
      campagne?: string | number | null
      payeLabel: string | null
      isSolde: boolean
      isNusuk: boolean
    }
  | {
      kind: 'nav' | 'action'
      id: string
      label: string
      sub: string
      href?: string
      action?: () => void
      icon: React.ComponentType<{ size?: number; className?: string }>
    }

function normalizeStr(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function CommandPaletteDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const { selectedYear } = useYear()
  const { isDirection, isIntermediaire, canViewAmounts, clearProfile } = useWorkProfile()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useLockBodyScroll(true)

  const { data: rawPelerins } = useQuery<any>(
    `SELECT id, prenom, nom_complet, num_passeport, telephone_pelerin, photo_url, total_paye, prix_package, devise, campagne, sur_plateforme_nusuk, reference
     FROM pelerins
     ORDER BY created_at DESC`
  )

  const canAccessCompta = isDirection || isIntermediaire || canViewAmounts

  const navActions = useMemo<CommandItem[]>(() => {
    const pages: CommandItem[] = [
      { kind: 'nav', id: 'nav-dashboard', label: 'Tableau de bord', sub: 'Vue synthétique & indicateurs', href: '/hajj/dashboard', icon: KaabaDashboardIcon },
      { kind: 'nav', id: 'nav-pelerins', label: 'Liste des pèlerins', sub: 'Dossiers, paiements et exports', href: '/hajj/liste-pelerins', icon: PilgrimsGroupIcon },
      { kind: 'nav', id: 'nav-ajouter', label: 'Nouveau pèlerin', sub: 'Scanner un passeport ou créer un dossier', href: '/hajj/ajouter-pelerin', icon: PassportAddIcon },
      { kind: 'nav', id: 'nav-hotels', label: 'Hôtels & Chambres', sub: 'Répartition La Mecque & Médine', href: '/hajj/repartition-hotels', icon: MedinaHotelIcon },
      { kind: 'nav', id: 'nav-documents', label: 'Documents', sub: 'Passeports et photos d’identité', href: '/hajj/documents', icon: VisaPassportOpenIcon },
      ...(isDirection
        ? [
            { kind: 'nav' as const, id: 'nav-etat', label: 'État général', sub: 'Pilotage global direction', href: '/hajj/etat-general', icon: QiblaCompassStatsIcon },
            { kind: 'nav' as const, id: 'nav-comparateur', label: 'Comparateur multi-campagnes', sub: 'Comparer vos campagnes année par année', href: '/hajj/comparateur', icon: CampaignCompareIcon },
          ]
        : []),
      ...(canAccessCompta
        ? [
            { kind: 'nav' as const, id: 'nav-compta', label: 'Comptabilité', sub: 'Encaissements, dépenses et bilans', href: '/hajj/comptabilite', icon: TreasuryLedgerIcon },
            { kind: 'nav' as const, id: 'nav-virements', label: 'Virements', sub: 'Transferts et justificatifs bancaires', href: '/hajj/virements', icon: FlightTransferIcon },
          ]
        : []),
      { kind: 'nav', id: 'nav-parametres', label: 'Paramètres', sub: 'Profil, sécurité, thème, synchro & préférences Hajj', href: '/hajj/parametres', icon: SettingsCompassIcon },
      ...(canViewAmounts
        ? [
            {
              kind: 'action' as const,
              id: 'act-client-mode',
              label: 'Mode Client à côté (Masquer montants)',
              sub: 'Masque immédiatement tous les montants et marges (Ctrl+Shift+H)',
              icon: MihrabLockIcon,
              action: () => {
                if (getHajjAmountsVisible()) {
                  setHajjAmountsVisible(false)
                  nativeToast('Mode client activé : montants masqués', 'info')
                } else {
                  nativeToast('Mode client déjà actif (déverrouillage par PIN requis)', 'info')
                }
              },
            },
          ]
        : []),
      {
        kind: 'action',
        id: 'act-lock',
        label: 'Changer / Verrouiller le profil',
        sub: 'Revenir à la sélection de profil',
        icon: MihrabLockIcon,
        action: () => {
          clearProfile()
          router.replace('/profile-selection')
        },
      },
    ]
    return pages
  }, [isDirection, canAccessCompta, clearProfile, router])

  const items = useMemo<CommandItem[]>(() => {
    const q = normalizeStr(query)
    const pelerinsList = rawPelerins ?? []

    const matchedPelerins: CommandItem[] = []
    if (q.length > 0) {
      for (const p of pelerinsList) {
        const fullName = `${p.prenom || ''} ${p.nom_complet || ''}`.trim()
        const hay = normalizeStr(
          `${fullName} ${p.num_passeport || ''} ${p.telephone_pelerin || ''} ${p.reference || ''}`
        )
        if (!hay.includes(q)) continue
        const devise = normalizeHajjCurrency(p.devise)
        const paye = Number(p.total_paye || 0)
        const prix = Number(p.prix_package || 0)
        const isSolde = prix > 0 && paye >= prix
        matchedPelerins.push({
          kind: 'pelerin',
          id: `pel-${p.id}`,
          label: fullName || 'Pèlerin',
          sub: [p.num_passeport || 'Sans passeport', p.telephone_pelerin].filter(Boolean).join(' • '),
          href: `/hajj/pelerin?id=${p.id}`,
          photoUrl: p.photo_url ? getPassportPublicUrl(p.photo_url) : null,
          initials: `${(p.prenom || '?')[0] || ''}${(p.nom_complet || '')[0] || ''}`.toUpperCase(),
          campagne: p.campagne,
          payeLabel: canViewAmounts ? formatHajjMoney(paye, devise, { compact: true }) : null,
          isSolde,
          isNusuk: Boolean(p.sur_plateforme_nusuk),
        })
        if (matchedPelerins.length >= 7) break
      }
    } else {
      // Par défaut : dossiers consultés récemment en priorité, complétés par les récents de la campagne
      const recentStored = getRecentPilgrims()
      const byId = new Map<string, any>(pelerinsList.map((p: any) => [String(p.id), p]))
      const seen = new Set<string>()

      for (const rec of recentStored) {
        const p = byId.get(String(rec.id))
        if (!p) continue
        seen.add(String(p.id))
        const fullName = `${p.prenom || ''} ${p.nom_complet || ''}`.trim()
        const devise = normalizeHajjCurrency(p.devise)
        const paye = Number(p.total_paye || 0)
        const prix = Number(p.prix_package || 0)
        matchedPelerins.push({
          kind: 'pelerin',
          id: `pel-${p.id}`,
          label: fullName || 'Pèlerin',
          sub: [p.num_passeport || 'Sans passeport', p.telephone_pelerin].filter(Boolean).join(' • '),
          href: `/hajj/pelerin?id=${p.id}`,
          photoUrl: p.photo_url ? getPassportPublicUrl(p.photo_url) : null,
          initials: `${(p.prenom || '?')[0] || ''}${(p.nom_complet || '')[0] || ''}`.toUpperCase(),
          campagne: p.campagne,
          payeLabel: canViewAmounts ? formatHajjMoney(paye, devise, { compact: true }) : null,
          isSolde: prix > 0 && paye >= prix,
          isNusuk: Boolean(p.sur_plateforme_nusuk),
        })
      }

      const scoped =
        selectedYear === 'all'
          ? pelerinsList
          : pelerinsList.filter((p) => String(p.campagne ?? '') === String(selectedYear))
      for (const p of scoped) {
        if (matchedPelerins.length >= 5) break
        if (seen.has(String(p.id))) continue
        const fullName = `${p.prenom || ''} ${p.nom_complet || ''}`.trim()
        const devise = normalizeHajjCurrency(p.devise)
        const paye = Number(p.total_paye || 0)
        const prix = Number(p.prix_package || 0)
        matchedPelerins.push({
          kind: 'pelerin',
          id: `pel-${p.id}`,
          label: fullName || 'Pèlerin',
          sub: [p.num_passeport || 'Sans passeport', p.telephone_pelerin].filter(Boolean).join(' • '),
          href: `/hajj/pelerin?id=${p.id}`,
          photoUrl: p.photo_url ? getPassportPublicUrl(p.photo_url) : null,
          initials: `${(p.prenom || '?')[0] || ''}${(p.nom_complet || '')[0] || ''}`.toUpperCase(),
          campagne: p.campagne,
          payeLabel: canViewAmounts ? formatHajjMoney(paye, devise, { compact: true }) : null,
          isSolde: prix > 0 && paye >= prix,
          isNusuk: Boolean(p.sur_plateforme_nusuk),
        })
      }
    }

    const matchedNav = q
      ? navActions.filter((n) => normalizeStr(`${n.label} ${n.sub}`).includes(q))
      : navActions

    return [...matchedPelerins, ...matchedNav]
  }, [query, rawPelerins, navActions, selectedYear, canViewAmounts])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const executeItem = (item: CommandItem) => {
    onClose()
    if (item.kind === 'action' && item.action) {
      item.action()
      return
    }
    if ('href' in item && item.href) {
      router.push(item.href)
    }
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((prev) => (items.length > 0 ? (prev - 1 + items.length) % items.length : 0))
      } else if (e.key === 'Enter') {
        const target = items[activeIndex]
        if (target) {
          e.preventDefault()
          executeItem(target)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [items, activeIndex, onClose])

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${activeIndex}"]`)
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  const pelerinItems = items.filter((i) => i.kind === 'pelerin')
  const navItems = items.filter((i) => i.kind !== 'pelerin')

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[10000] bg-slate-950/45 backdrop-blur-xs flex items-start justify-center pt-[11vh] px-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[600px] bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
      >
        {/* Champ de recherche */}
        <div className="flex items-center gap-3 px-4 h-14 border-b border-slate-100">
          <Search size={18} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un pèlerin (nom, passeport, tél) ou une page…"
            className="flex-1 bg-transparent text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-500">
            Échap
          </kbd>
        </div>

        {/* Résultats */}
        <div ref={listRef} className="max-h-[60vh] overflow-y-auto overscroll-contain p-2 space-y-2">
          {items.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-bold text-slate-700">Aucun résultat pour « {query} »</p>
              <p className="text-xs text-slate-400 mt-1">Essayez un prénom, un numéro de passeport ou le nom d'une page.</p>
            </div>
          ) : (
            <>
              {pelerinItems.length > 0 && (
                <div>
                  <p className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    {query ? `Pèlerins (${pelerinItems.length})` : 'Dossiers récents'}
                  </p>
                  <div className="space-y-0.5">
                    {pelerinItems.map((item) => {
                      if (item.kind !== 'pelerin') return null
                      const idx = items.indexOf(item)
                      const active = idx === activeIndex
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-cmd-idx={idx}
                          onMouseEnter={() => {
                            setActiveIndex(idx)
                            router.prefetch(item.href)
                          }}
                          onClick={() => executeItem(item)}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                            active ? 'bg-blue-50 text-blue-950' : 'text-slate-800 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200/80 overflow-hidden flex items-center justify-center shrink-0">
                              {item.photoUrl ? (
                                <img src={item.photoUrl} alt={item.label} className="w-full h-full object-cover object-top" />
                              ) : (
                                <span className="text-xs font-black text-slate-600">{item.initials}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold truncate">{item.label}</span>
                                {item.campagne && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 tabular-nums shrink-0">
                                    {item.campagne}
                                  </span>
                                )}
                                {item.isNusuk && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" title="Inscrit Nusuk" />
                                )}
                              </div>
                              <p className="text-xs text-slate-400 font-medium truncate flex items-center gap-1">
                                <span className="font-mono">{item.sub}</span>
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {item.payeLabel && (
                              <span
                                className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-lg ${
                                  item.isSolde
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {item.payeLabel}
                              </span>
                            )}
                            {active && <CornerDownLeft size={14} className="text-blue-600" />}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {navItems.length > 0 && (
                <div>
                  <p className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Navigation & Actions
                  </p>
                  <div className="space-y-0.5">
                    {navItems.map((item) => {
                      const idx = items.indexOf(item)
                      const active = idx === activeIndex
                      const Icon = item.icon
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-cmd-idx={idx}
                          onMouseEnter={() => {
                            setActiveIndex(idx)
                            if (item.href) router.prefetch(item.href)
                          }}
                          onClick={() => executeItem(item)}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                            active ? 'bg-blue-50 text-blue-950' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              <Icon size={15} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">{item.label}</p>
                              <p className="text-[11px] text-slate-400 truncate">{item.sub}</p>
                            </div>
                          </div>
                          {active && <ArrowRight size={14} className="text-blue-600 shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Pied de palette clavier */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-medium">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600">↑</kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600">↓</kbd>
              naviguer
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-600">Entrée</kbd>
              ouvrir
            </span>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1">
            <Phone size={11} className="opacity-60" /> Recherche locale instantanée
          </span>
        </div>
      </div>
    </div>
  )
}

export default function DesktopCommandPalette() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((prev) => !prev)
      }
    }
    const onCustomOpen = () => setOpen(true)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('agencepro:open-command-palette', onCustomOpen)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('agencepro:open-command-palette', onCustomOpen)
    }
  }, [])

  if (!open) return null
  return <CommandPaletteDialog onClose={() => setOpen(false)} />
}
