'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@powersync/react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Download,
  Loader2,
  Minus,
} from 'lucide-react'
import ClientModeFinancialShield from '@/components/hajj/ClientModeFinancialShield'
import ClientPrivacyToggleButton from '@/components/hajj/ClientPrivacyToggleButton'
import { CampaignCompareIcon } from '@/components/icons/HajjNavIcons'
import {
  HAJJ_CURRENCIES,
  HAJJ_CURRENCY_MAP,
  formatHajjMoney,
  formatHajjMoneyPdf,
  formatHajjNumber,
  normalizeHajjCurrency,
  type HajjCurrency,
} from '@/lib/hajjCurrency'
import { saveBlobToDevice } from '@/lib/nativeShare'
import { hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'

interface RawPelerin {
  id: string
  campagne?: number | string | null
  date_inscription?: string | null
  created_at?: string | null
  devise?: string | null
  prix_package?: number | null
  total_paye?: number | null
  document_url?: string | null
  photo_url?: string | null
  visa_obtenu?: number | null
  sur_plateforme_nusuk?: number | null
  sur_plateforme_gouv?: number | null
}

interface RawDepense {
  id: string
  type_cible?: string | null
  cible_valeur?: string | null
  montant?: number | null
  devise?: string | null
  created_at?: string | null
}

interface CampaignMetrics {
  year: number
  pelerinsCount: number
  dossiersCompletsPct: number
  visasPct: number
  nusukPct: number
  caAttendu: number
  encaisse: number
  resteACollecter: number
  recouvrementPct: number
  depenses: number
  margeNette: number
  margePct: number
  forfaitMoyen: number
  coutMoyenPelerin: number
  margeMoyennePelerin: number
}

function extractPelerinYear(p: RawPelerin): number | null {
  if (p.campagne !== undefined && p.campagne !== null && String(p.campagne).trim() !== '') {
    const y = Number(p.campagne)
    if (!Number.isNaN(y) && y >= 2020 && y <= 2100) return y
  }
  const src = p.date_inscription || p.created_at
  if (src) {
    const y = new Date(src).getFullYear()
    if (!Number.isNaN(y) && y >= 2020 && y <= 2100) return y
  }
  return null
}

function extractDepenseYear(d: RawDepense, pelerinYearById: Map<string, number>): number | null {
  if (d.type_cible === 'pelerin' && d.cible_valeur) {
    const ids = d.cible_valeur.split(',').map((s) => s.trim()).filter(Boolean)
    for (const id of ids) {
      const y = pelerinYearById.get(id)
      if (y) return y
    }
  }
  if (d.created_at) {
    const y = new Date(d.created_at).getFullYear()
    if (!Number.isNaN(y) && y >= 2020 && y <= 2100) return y
  }
  return null
}

function calcDeltaPct(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return Math.round(((current - previous) / Math.abs(previous)) * 100)
}

function DeltaBadge({
  delta,
  invertGood = false,
}: {
  delta: number | null
  invertGood?: boolean
}) {
  if (delta === null) {
    return <span className="text-[11px] text-slate-400 font-medium">—</span>
  }
  if (delta === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400 tabular-nums">
        <Minus size={12} /> 0%
      </span>
    )
  }
  const isPositive = delta > 0
  const isGood = invertGood ? !isPositive : isPositive
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${
        isGood ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
      }`}
    >
      {isPositive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
      {isPositive ? `+${delta}%` : `${delta}%`}
    </span>
  )
}

/**
 * Comparateur Multi-Campagnes Direction (#15) :
 * Compare vos campagnes Hajj année par année (pèlerins, encaissements, dépenses,
 * coût moyen par pèlerin, forfait moyen et marge nette) — 100 % PowerSync hors-ligne.
 */
export default function ComparateurCampagnesPage() {
  const [selectedDevise, setSelectedDevise] = useState<HajjCurrency>('FCFA')
  const [exportingPdf, setExportingPdf] = useState(false)

  const { data: rawPelerins = [], isLoading: loadingPelerins } = useQuery<RawPelerin>(
    `SELECT id, campagne, date_inscription, created_at, devise, prix_package, total_paye,
            document_url, photo_url, visa_obtenu, sur_plateforme_nusuk, sur_plateforme_gouv
     FROM pelerins`
  )

  const { data: rawDepenses = [], isLoading: loadingDepenses } = useQuery<RawDepense>(
    `SELECT id, type_cible, cible_valeur, montant, devise, created_at FROM depenses_hajj`
  )

  const campaigns = useMemo<CampaignMetrics[]>(() => {
    const pelerinYearById = new Map<string, number>()
    const pelerinsByYear = new Map<number, RawPelerin[]>()

    for (const p of rawPelerins) {
      const year = extractPelerinYear(p)
      if (!year) continue
      pelerinYearById.set(p.id, year)
      if (normalizeHajjCurrency(p.devise) !== selectedDevise) continue
      const list = pelerinsByYear.get(year) || []
      list.push(p)
      pelerinsByYear.set(year, list)
    }

    const depensesByYear = new Map<number, number>()
    for (const d of rawDepenses) {
      if (normalizeHajjCurrency(d.devise) !== selectedDevise) continue
      const year = extractDepenseYear(d, pelerinYearById)
      if (!year) continue
      depensesByYear.set(year, (depensesByYear.get(year) || 0) + Number(d.montant || 0))
    }

    const years = Array.from(
      new Set<number>([...pelerinsByYear.keys(), ...depensesByYear.keys()])
    ).sort((a, b) => b - a)

    return years.map((year) => {
      const list = pelerinsByYear.get(year) || []
      const count = list.length
      const caAttendu = list.reduce((s, p) => s + Number(p.prix_package || 0), 0)
      const encaisse = list.reduce((s, p) => s + Number(p.total_paye || 0), 0)
      const resteACollecter = Math.max(0, caAttendu - encaisse)
      const depenses = depensesByYear.get(year) || 0
      const margeNette = encaisse - depenses

      const complets = list.filter((p) => Boolean(p.document_url)).length
      const visas = list.filter((p) => Boolean(p.visa_obtenu)).length
      const nusuk = list.filter((p) => Boolean(p.sur_plateforme_nusuk)).length

      return {
        year,
        pelerinsCount: count,
        dossiersCompletsPct: count > 0 ? Math.round((complets / count) * 100) : 0,
        visasPct: count > 0 ? Math.round((visas / count) * 100) : 0,
        nusukPct: count > 0 ? Math.round((nusuk / count) * 100) : 0,
        caAttendu,
        encaisse,
        resteACollecter,
        recouvrementPct: caAttendu > 0 ? Math.min(100, Math.round((encaisse / caAttendu) * 100)) : 0,
        depenses,
        margeNette,
        margePct: encaisse > 0 ? Math.round((margeNette / encaisse) * 100) : 0,
        forfaitMoyen: count > 0 ? Math.round(caAttendu / count) : 0,
        coutMoyenPelerin: count > 0 ? Math.round(depenses / count) : 0,
        margeMoyennePelerin: count > 0 ? Math.round(margeNette / count) : 0,
      }
    })
  }, [rawPelerins, rawDepenses, selectedDevise])

  const [yearA, setYearA] = useState<number | null>(null)
  const [yearB, setYearB] = useState<number | null>(null)

  const activeA = useMemo(() => {
    if (campaigns.length === 0) return null
    return campaigns.find((c) => c.year === yearA) || campaigns[0]
  }, [campaigns, yearA])

  const activeB = useMemo(() => {
    if (campaigns.length < 2) return null
    return campaigns.find((c) => c.year === yearB && c.year !== activeA?.year) || campaigns[1]
  }, [campaigns, yearB, activeA])

  const maxEncaisse = useMemo(
    () => Math.max(1, ...campaigns.map((c) => Math.max(c.encaisse, c.caAttendu, c.depenses))),
    [campaigns]
  )

  const handleExportPdf = async () => {
    if (campaigns.length === 0) return
    setExportingPdf(true)
    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ])
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
      const pageW = doc.internal.pageSize.getWidth()

      doc.setFillColor(15, 23, 42)
      doc.rect(0, 0, pageW, 26, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(14)
      doc.text('COMPARATEUR MULTI-CAMPAGNES HAJJ', 14, 12)
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(203, 213, 225)
      doc.text(
        `Devise : ${HAJJ_CURRENCY_MAP[selectedDevise].label}  •  Édité le ${new Date().toLocaleDateString('fr-FR')}`,
        14,
        19
      )

      autoTable(doc, {
        startY: 32,
        head: [[
          'Campagne',
          'Pèlerins',
          'Visas',
          'Forfait moyen',
          'CA attendu',
          'Encaissé',
          'Dépenses',
          'Coût / pèlerin',
          'Marge nette',
          'Marge %',
        ]],
        body: campaigns.map((c) => [
          `Hajj ${c.year}`,
          String(c.pelerinsCount),
          `${c.visasPct}%`,
          formatHajjMoneyPdf(c.forfaitMoyen, selectedDevise),
          formatHajjMoneyPdf(c.caAttendu, selectedDevise),
          formatHajjMoneyPdf(c.encaisse, selectedDevise),
          formatHajjMoneyPdf(c.depenses, selectedDevise),
          formatHajjMoneyPdf(c.coutMoyenPelerin, selectedDevise),
          formatHajjMoneyPdf(c.margeNette, selectedDevise),
          `${c.margePct}%`,
        ]),
        theme: 'grid',
        styles: { fontSize: 8.5, cellPadding: 2.8, textColor: [30, 41, 59] },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255], fontStyle: 'bold' },
      })

      const fileName = `Comparateur_Campagnes_${selectedDevise}_${new Date().toISOString().slice(0, 10)}.pdf`
      await saveBlobToDevice({
        blob: doc.output('blob'),
        fileName,
        mimeType: 'application/pdf',
      })
      hapticSuccess()
      nativeToast('Synthèse PDF multi-campagnes générée', 'success')
    } catch {
      nativeToast('Erreur lors de l’export PDF', 'error')
    } finally {
      setExportingPdf(false)
    }
  }

  const loading = loadingPelerins || loadingDepenses

  return (
    <ClientModeFinancialShield pageTitle="Comparateur Multi-Campagnes">
      <div className="min-h-screen w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-28 md:pb-16 space-y-6 text-slate-900 dark:text-[#F1F5F9]">
        {/* En-tête éditorial épuré */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <CampaignCompareIcon
              size={24}
              strokeWidth={1.65}
              className="text-blue-600 dark:text-[#60A5FA] mt-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
                Comparateur multi-campagnes
              </h1>
              <p className="text-xs text-slate-500 dark:text-[#9AA3B2] mt-0.5">
                Évolution des effectifs, encaissements, coûts moyens et marges année par année
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <ClientPrivacyToggleButton />

            <div className="inline-flex items-center p-1 rounded-xl bg-white dark:bg-[#161920] border border-slate-200 dark:border-[#242935]">
              {HAJJ_CURRENCIES.map((cur) => {
                const active = selectedDevise === cur.code
                return (
                  <button
                    key={cur.code}
                    type="button"
                    onClick={() => {
                      hapticTap()
                      setSelectedDevise(cur.code)
                    }}
                    className={`h-7 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-slate-900 dark:bg-[#2563EB] text-white'
                        : 'text-slate-600 dark:text-[#9AA3B2] hover:text-slate-900'
                    }`}
                  >
                    {cur.shortLabel}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleExportPdf()}
              disabled={exportingPdf || campaigns.length === 0}
              className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition cursor-pointer disabled:opacity-50"
            >
              {exportingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>PDF</span>
            </button>
          </div>
        </header>

        {loading ? (
          <div className="py-16 flex items-center justify-center">
            <Loader2 size={24} className="animate-spin text-blue-600" />
          </div>
        ) : campaigns.length === 0 ? (
          <div className="py-16 text-center rounded-2xl bg-white dark:bg-[#161920] border border-slate-200/80 dark:border-[#242935] px-6 space-y-2">
            <CampaignCompareIcon size={28} className="text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-800 dark:text-[#F1F5F9]">
              Aucune donnée en {HAJJ_CURRENCY_MAP[selectedDevise].label}
            </p>
            <p className="text-xs text-slate-500">
              Changez de devise ci-dessus ou enregistrez vos pèlerins pour comparer vos campagnes.
            </p>
          </div>
        ) : (
          <>
            {/* 1. Comparaison face-à-face (Campagne A vs Campagne B) */}
            {activeA && activeB && (
              <section className="rounded-2xl bg-white dark:bg-[#161920] border border-slate-200/80 dark:border-[#242935] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-[#222733]">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                      Face-à-face
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#9AA3B2]">
                      Évolution de la campagne {activeA.year} par rapport à {activeB.year}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={activeA.year}
                      onChange={(e) => setYearA(Number(e.target.value))}
                      className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] font-bold text-slate-900 dark:text-[#F1F5F9] outline-none"
                    >
                      {campaigns.map((c) => (
                        <option key={c.year} value={c.year}>
                          Hajj {c.year}
                        </option>
                      ))}
                    </select>
                    <span className="text-slate-400 font-semibold">vs</span>
                    <select
                      value={activeB.year}
                      onChange={(e) => setYearB(Number(e.target.value))}
                      className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] font-bold text-slate-900 dark:text-[#F1F5F9] outline-none"
                    >
                      {campaigns
                        .filter((c) => c.year !== activeA.year)
                        .map((c) => (
                          <option key={c.year} value={c.year}>
                            Hajj {c.year}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      label: 'Pèlerins inscrits',
                      valA: formatHajjNumber(activeA.pelerinsCount),
                      valB: `${formatHajjNumber(activeB.pelerinsCount)} en ${activeB.year}`,
                      delta: calcDeltaPct(activeA.pelerinsCount, activeB.pelerinsCount),
                    },
                    {
                      label: 'Encaissé réel',
                      valA: formatHajjMoney(activeA.encaisse, selectedDevise, { compact: true }),
                      valB: `${formatHajjMoney(activeB.encaisse, selectedDevise, { compact: true })} en ${activeB.year}`,
                      delta: calcDeltaPct(activeA.encaisse, activeB.encaisse),
                    },
                    {
                      label: 'Coût moyen / pèlerin',
                      valA: formatHajjMoney(activeA.coutMoyenPelerin, selectedDevise, { compact: true }),
                      valB: `${formatHajjMoney(activeB.coutMoyenPelerin, selectedDevise, { compact: true })} en ${activeB.year}`,
                      delta: calcDeltaPct(activeA.coutMoyenPelerin, activeB.coutMoyenPelerin),
                      invertGood: true,
                    },
                    {
                      label: 'Marge nette',
                      valA: formatHajjMoney(activeA.margeNette, selectedDevise, { compact: true }),
                      valB: `${formatHajjMoney(activeB.margeNette, selectedDevise, { compact: true })} en ${activeB.year}`,
                      delta: calcDeltaPct(activeA.margeNette, activeB.margeNette),
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="space-y-1.5 border-l-2 border-slate-200 dark:border-[#2A303E] pl-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-[#9AA3B2]">
                          {kpi.label}
                        </span>
                        <DeltaBadge delta={kpi.delta} invertGood={kpi.invertGood} />
                      </div>
                      <p className="text-lg sm:text-xl font-bold tabular-nums text-slate-900 dark:text-[#F1F5F9]">
                        {kpi.valA}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">{kpi.valB}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 2. Barres visuelles comparatives (Encaissé vs Dépenses) */}
            <section className="rounded-2xl bg-white dark:bg-[#161920] border border-slate-200/80 dark:border-[#242935] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                  Évolution encaissements & dépenses ({HAJJ_CURRENCY_MAP[selectedDevise].shortLabel})
                </h2>
                <div className="flex items-center gap-4 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Encaissé
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-[#3A4254]" /> Dépenses
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                {campaigns.map((c) => {
                  const pctEnc = Math.max(2, Math.round((c.encaisse / maxEncaisse) * 100))
                  const pctDep = c.depenses > 0 ? Math.max(2, Math.round((c.depenses / maxEncaisse) * 100)) : 0
                  return (
                    <div key={c.year} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-[#F1F5F9]">
                          Campagne {c.year}{' '}
                          <span className="text-slate-400 font-medium">
                            ({c.pelerinsCount} pèlerin{c.pelerinsCount > 1 ? 's' : ''})
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums text-slate-700 dark:text-[#CBD5E1]">
                          Marge :{' '}
                          <span
                            className={
                              c.margeNette >= 0
                                ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                                : 'text-rose-600 dark:text-rose-400 font-bold'
                            }
                          >
                            {formatHajjMoney(c.margeNette, selectedDevise, { compact: true })} ({c.margePct}%)
                          </span>
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1E222B] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-blue-600 transition-all duration-500"
                            style={{ width: `${pctEnc}%` }}
                          />
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1E222B] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-slate-400 dark:bg-[#475569] transition-all duration-500"
                            style={{ width: `${pctDep}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* 3. Tableau récapitulatif complet de toutes les campagnes */}
            <section className="rounded-2xl bg-white dark:bg-[#161920] border border-slate-200/80 dark:border-[#242935] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-[#222733]">
                <h2 className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                  Tableau détaillé par campagne
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-[#222733] text-[11px] font-semibold text-slate-500 dark:text-[#9AA3B2]">
                      <th className="py-3 px-4">Campagne</th>
                      <th className="py-3 px-3 text-right">Pèlerins</th>
                      <th className="py-3 px-3 text-right">Visas</th>
                      <th className="py-3 px-3 text-right">Forfait moy.</th>
                      <th className="py-3 px-3 text-right">Encaissé</th>
                      <th className="py-3 px-3 text-right">Dépenses</th>
                      <th className="py-3 px-3 text-right">Coût / pèl.</th>
                      <th className="py-3 px-4 text-right">Marge nette</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#222733]">
                    {campaigns.map((c) => (
                      <tr
                        key={c.year}
                        className="hover:bg-slate-50/70 dark:hover:bg-[#1B202A] transition-colors"
                      >
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-[#F1F5F9] whitespace-nowrap">
                          Hajj {c.year}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-semibold">
                          {formatHajjNumber(c.pelerinsCount)}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-slate-500">
                          {c.visasPct}%
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums whitespace-nowrap">
                          {formatHajjMoney(c.forfaitMoyen, selectedDevise, { compact: true })}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-semibold text-blue-600 dark:text-[#60A5FA] whitespace-nowrap">
                          {formatHajjMoney(c.encaisse, selectedDevise, { compact: true })}
                          <span className="block text-[10px] font-medium text-slate-400">
                            {c.recouvrementPct}% du CA
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-slate-600 dark:text-[#CBD5E1] whitespace-nowrap">
                          {formatHajjMoney(c.depenses, selectedDevise, { compact: true })}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-slate-500 whitespace-nowrap">
                          {formatHajjMoney(c.coutMoyenPelerin, selectedDevise, { compact: true })}
                        </td>
                        <td
                          className={`py-3.5 px-4 text-right tabular-nums font-bold whitespace-nowrap ${
                            c.margeNette >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatHajjMoney(c.margeNette, selectedDevise, { compact: true })}
                          <span className="block text-[10px] font-medium opacity-75">
                            {c.margePct}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </ClientModeFinancialShield>
  )
}
