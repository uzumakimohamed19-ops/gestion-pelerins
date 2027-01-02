'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Circle,
  Loader2,
  MessageCircle,
  Plane,
  Receipt,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { verifyReceiptToken, type SignedReceiptPayload } from '@/lib/hajjReceiptAuth'
import { formatHajjMoney, type HajjCurrency } from '@/lib/hajjCurrency'

interface TrackingResponse {
  agence: {
    nom: string
    telephone: string
    adresse: string
    logo: string | null
  }
  pelerin: {
    nomComplet: string
    passeportMasque: string
    campagne: number | string | null
    forfait: string
    devise: HajjCurrency
    prixPackage: number
    totalPaye: number
    resteAPayer: number
    etapes: {
      dossierRecu: boolean
      photoValidee: boolean
      inscritGouv: boolean
      inscritNusuk: boolean
      visaObtenu: boolean
      soldeComplet: boolean
    }
    hebergement: {
      hotelMecque: string | null
      chambreMecque: string | null
      hotelMedine: string | null
      chambreMedine: string | null
    }
    vol: {
      depart: string | null
      retour: string | null
    }
    famille: { groupe: string; relation: string } | null
    paiements: Array<{
      id: string
      amount: number
      date: string | null
      mode: string
    }>
  }
}

function fmtDate(iso?: string | null): string {
  if (!iso) return 'À confirmer'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
}

function SuiviContent() {
  const searchParams = useSearchParams()
  const verifyToken = searchParams.get('verify')
  const urlId = searchParams.get('id') || ''
  const urlCode = searchParams.get('code') || ''

  // Mode 1 : Vérification cryptographique d'un reçu QR (#14)
  const [receiptCheck, setReceiptCheck] = useState<{
    loading: boolean
    valid?: boolean
    payload?: SignedReceiptPayload
    reason?: string
  }>({ loading: Boolean(verifyToken) })

  useEffect(() => {
    if (!verifyToken) return
    let mounted = true
    setReceiptCheck({ loading: true })
    void verifyReceiptToken(verifyToken).then((res) => {
      if (!mounted) return
      setReceiptCheck({
        loading: false,
        valid: res.valid,
        payload: res.payload,
        reason: res.reason,
      })
    })
    return () => {
      mounted = false
    }
  }, [verifyToken])

  // Mode 2 : Portail Suivi Pèlerin (#16)
  const [passportInput, setPassportInput] = useState('')
  const [codeInput, setCodeInput] = useState(urlCode)
  const [loadingTracking, setLoadingTracking] = useState(false)
  const [trackingError, setTrackingError] = useState<string | null>(null)
  const [trackingData, setTrackingData] = useState<TrackingResponse | null>(null)

  const fetchTracking = useCallback(
    async (params: { id?: string; passport?: string; code: string }) => {
      setLoadingTracking(true)
      setTrackingError(null)
      try {
        const res = await fetch('/api/suivi-pelerin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        })
        const json = await res.json()
        if (!res.ok) {
          setTrackingError(json?.error || 'Impossible de charger ce dossier.')
          setTrackingData(null)
        } else {
          setTrackingData(json as TrackingResponse)
        }
      } catch {
        setTrackingError('Connexion internet requise pour consulter votre suivi en direct.')
        setTrackingData(null)
      } finally {
        setLoadingTracking(false)
      }
    },
    []
  )

  useEffect(() => {
    if (!verifyToken && urlId && urlCode) {
      void fetchTracking({ id: urlId, code: urlCode })
    }
  }, [verifyToken, urlId, urlCode, fetchTracking])

  const handleManualLookup = (e: React.FormEvent) => {
    e.preventDefault()
    if (!passportInput.trim() || !codeInput.trim()) {
      setTrackingError('Renseignez votre numéro de passeport et votre code d’accès à 6 caractères.')
      return
    }
    void fetchTracking({ passport: passportInput.trim(), code: codeInput.trim() })
  }

  // ─── AFFICHAGE MODE 1 : VÉRIFICATION QR D'UN REÇU (#14) ───
  if (verifyToken) {
    return (
      <div className="public-tracking-page min-h-[100dvh] bg-[#F8F9FB] dark:bg-[#0E1014] flex flex-col items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-white dark:bg-[#161920] rounded-3xl border border-slate-200/80 dark:border-[#242935] p-6 sm:p-7 space-y-5">
          {receiptCheck.loading ? (
            <div className="py-12 flex flex-col items-center gap-3">
              <Loader2 size={26} className="animate-spin text-blue-600" />
              <p className="text-xs font-semibold text-slate-500">Vérification du reçu…</p>
            </div>
          ) : receiptCheck.valid && receiptCheck.payload ? (
            <>
              <div className="flex items-start gap-3">
                <ShieldCheck size={28} strokeWidth={1.65} className="text-emerald-600 shrink-0" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600">
                    Reçu officiel authentifié
                  </p>
                  <h1 className="text-lg font-bold text-slate-900 dark:text-[#F1F5F9] tracking-tight mt-0.5">
                    {receiptCheck.payload.ag}
                  </h1>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-900 text-white p-5 space-y-1">
                <p className="text-[11px] text-slate-400 font-medium">
                  {receiptCheck.payload.k === 't' ? 'Total récapitulatif vérifié' : 'Montant encaissé vérifié'}
                </p>
                <p className="text-2xl font-bold tabular-nums">
                  {formatHajjMoney(receiptCheck.payload.amt, receiptCheck.payload.cur)}
                </p>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-[#222733] text-xs">
                {[
                  ['N° de reçu', receiptCheck.payload.ref],
                  ['Pèlerin', receiptCheck.payload.pl],
                  ['Passeport', receiptCheck.payload.pp],
                  ['Date', receiptCheck.payload.dt],
                  ['Sceau cryptographique', receiptCheck.payload.seal],
                ].map(([label, value]) => (
                  <div key={label} className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="font-bold text-slate-900 dark:text-[#F1F5F9] text-right font-mono">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>

              <p className="text-[11px] text-slate-400 text-center leading-relaxed pt-1">
                La signature cryptographique correspond exactement aux informations imprimées sur ce reçu.
              </p>
            </>
          ) : (
            <div className="py-4 text-center space-y-3">
              <AlertTriangle size={34} strokeWidth={1.6} className="text-rose-600 mx-auto" />
              <h1 className="text-lg font-bold text-slate-900 dark:text-[#F1F5F9]">
                Reçu non conforme
              </h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                {receiptCheck.reason || 'Ce QR Code ne correspond pas à un reçu valide.'}
              </p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ─── AFFICHAGE MODE 2 : PORTAIL SUIVI PÈLERIN (#16) ───
  const p = trackingData?.pelerin
  const ag = trackingData?.agence

  const progressSteps = p
    ? [
        { label: 'Passeport & dossier reçus', done: p.etapes.dossierRecu },
        { label: 'Inscription plateforme officielle', done: p.etapes.inscritGouv },
        { label: 'Dossier Nusuk validé', done: p.etapes.inscritNusuk },
        { label: 'Visa Hajj obtenu', done: p.etapes.visaObtenu },
        { label: 'Forfait soldé', done: p.etapes.soldeComplet },
      ]
    : []

  const doneCount = progressSteps.filter((s) => s.done).length
  const pctPaid =
    p && p.prixPackage > 0 ? Math.min(100, Math.round((p.totalPaye / p.prixPackage) * 100)) : 0

  const waDigits = (ag?.telephone || '').replace(/\D/g, '')
  const waHref = waDigits
    ? `https://wa.me/${waDigits.length === 8 ? `223${waDigits}` : waDigits}?text=${encodeURIComponent(
        `Bonjour ${ag?.nom || ''}, je vous contacte au sujet de mon dossier Hajj (${p?.nomComplet || ''}).`
      )}`
    : null

  return (
    <div className="public-tracking-page min-h-[100dvh] bg-[#F8F9FB] dark:bg-[#0E1014] px-4 py-8 sm:py-12">
      <div className="w-full max-w-xl mx-auto space-y-5">
        {/* En-tête portail */}
        <div className="text-center space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-blue-600">
            Suivi dossier pèlerin
          </p>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-[#F1F5F9] tracking-tight">
            {ag?.nom || 'Espace Suivi Hajj'}
          </h1>
          {!p && (
            <p className="text-xs text-slate-500 dark:text-[#9AA3B2]">
              Consultez en direct l’avancement de votre visa, vos paiements, votre hôtel et votre vol.
            </p>
          )}
        </div>

        {/* Chargement lien direct */}
        {loadingTracking && !p && (
          <div className="bg-white dark:bg-[#161920] rounded-3xl border border-slate-200/80 dark:border-[#242935] py-14 flex flex-col items-center gap-3">
            <Loader2 size={26} className="animate-spin text-blue-600" />
            <p className="text-xs font-semibold text-slate-500">Chargement de votre dossier…</p>
          </div>
        )}

        {/* Formulaire d'accès manuel si ouvert sans lien complet ou en cas d'erreur */}
        {!loadingTracking && !p && (
          <form
            onSubmit={handleManualLookup}
            className="bg-white dark:bg-[#161920] rounded-3xl border border-slate-200/80 dark:border-[#242935] p-6 space-y-4"
          >
            {trackingError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{trackingError}</span>
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-[#CBD5E1] block mb-1.5">
                Numéro de passeport
              </label>
              <input
                type="text"
                value={passportInput}
                onChange={(e) => setPassportInput(e.target.value.toUpperCase())}
                placeholder="Ex : AB1234567"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-sm font-semibold uppercase outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 dark:text-[#CBD5E1] block mb-1.5">
                Code d’accès privé (6 caractères)
              </label>
              <input
                type="text"
                maxLength={6}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Ex : H7K9P2"
                className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-sm font-bold font-mono tracking-[0.2em] uppercase outline-none focus:border-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={loadingTracking}
              className="w-full h-11 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer"
            >
              <Search size={15} />
              <span>Consulter mon dossier</span>
            </button>
          </form>
        )}

        {/* Dossier pèlerin vérifié */}
        {p && ag && (
          <div className="space-y-4">
            {/* Identité pèlerin */}
            <section className="bg-white dark:bg-[#161920] rounded-3xl border border-slate-200/80 dark:border-[#242935] p-5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-blue-600">
                  {p.campagne ? `Campagne Hajj ${p.campagne}` : 'Dossier Hajj'} · {p.forfait}
                </p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-[#F1F5F9] truncate mt-0.5">
                  {p.nomComplet}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  Passeport : {p.passeportMasque}
                </p>
              </div>
              {p.famille && (
                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-[#CBD5E1]">
                    <Users size={13} className="text-blue-600" />
                    {p.famille.groupe}
                  </span>
                </div>
              )}
            </section>

            {/* Avancement administratif */}
            <section className="bg-white dark:bg-[#161920] rounded-3xl border border-slate-200/80 dark:border-[#242935] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                  Avancement du dossier
                </h3>
                <span className="text-xs font-bold text-blue-600 tabular-nums">
                  {doneCount} / {progressSteps.length} étapes
                </span>
              </div>

              <div className="space-y-2.5">
                {progressSteps.map((step) => (
                  <div key={step.label} className="flex items-center gap-3 text-xs">
                    {step.done ? (
                      <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
                    ) : (
                      <Circle size={17} className="text-slate-300 dark:text-[#3A4254] shrink-0" />
                    )}
                    <span
                      className={
                        step.done
                          ? 'font-semibold text-slate-900 dark:text-[#F1F5F9]'
                          : 'text-slate-400'
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Paiements */}
            <section className="bg-slate-900 text-white rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400">Situation financière</span>
                <span className="text-xs font-bold text-emerald-400 tabular-nums">{pctPaid}% réglé</span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-[11px] text-slate-400">Déjà versé</p>
                  <p className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                    {formatHajjMoney(p.totalPaye, p.devise)}
                  </p>
                </div>
                <div className="border-l border-white/10 pl-4">
                  <p className="text-[11px] text-slate-400">Reste à payer</p>
                  <p className="text-lg font-bold text-white tabular-nums mt-0.5">
                    {p.resteAPayer <= 0 ? 'Soldé' : formatHajjMoney(p.resteAPayer, p.devise)}
                  </p>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                  style={{ width: `${pctPaid}%` }}
                />
              </div>

              {p.paiements.length > 0 && (
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                    <Receipt size={13} /> Historique des versements ({p.paiements.length})
                  </p>
                  <div className="divide-y divide-white/10 text-xs">
                    {p.paiements.map((pm) => (
                      <div key={pm.id} className="py-2 flex items-center justify-between gap-2">
                        <span className="text-slate-300">
                          {fmtDate(pm.date)} · {pm.mode}
                        </span>
                        <span className="font-bold tabular-nums text-white">
                          {formatHajjMoney(pm.amount, p.devise)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Hébergement & Vols */}
            <section className="bg-white dark:bg-[#161920] rounded-3xl border border-slate-200/80 dark:border-[#242935] p-5 space-y-4">
              <h3 className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9]">
                Hôtels & Vols
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div className="space-y-1">
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Building2 size={13} className="text-blue-600" /> Hôtel La Mecque
                  </p>
                  <p className="font-bold text-slate-900 dark:text-[#F1F5F9]">
                    {p.hebergement.hotelMecque || 'En cours d’attribution'}
                  </p>
                  {p.hebergement.chambreMecque && (
                    <p className="text-[11px] text-slate-500">Chambre {p.hebergement.chambreMecque}</p>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Building2 size={13} className="text-emerald-600" /> Hôtel Médine
                  </p>
                  <p className="font-bold text-slate-900 dark:text-[#F1F5F9]">
                    {p.hebergement.hotelMedine || 'En cours d’attribution'}
                  </p>
                  {p.hebergement.chambreMedine && (
                    <p className="text-[11px] text-slate-500">Chambre {p.hebergement.chambreMedine}</p>
                  )}
                </div>

                <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-[#222733]">
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Plane size={13} className="text-blue-600" /> Vol Aller
                  </p>
                  <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    {fmtDate(p.vol.depart)}
                  </p>
                </div>

                <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-[#222733]">
                  <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Calendar size={13} className="text-slate-500" /> Vol Retour
                  </p>
                  <p className="font-semibold text-slate-900 dark:text-[#F1F5F9]">
                    {fmtDate(p.vol.retour)}
                  </p>
                </div>
              </div>
            </section>

            {/* Contact Agence */}
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle size={16} />
                <span>Contacter {ag.nom} sur WhatsApp</span>
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default function SuiviPelerinPage() {
  return (
    <Suspense
      fallback={
        <div className="public-tracking-page min-h-[100dvh] flex items-center justify-center bg-[#F8F9FB] dark:bg-[#0E1014]">
          <Loader2 size={24} className="animate-spin text-blue-600" />
        </div>
      }
    >
      <SuiviContent />
    </Suspense>
  )
}
