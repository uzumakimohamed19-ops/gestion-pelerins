'use client'

import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageCircle, Plane, Receipt, Send, ShieldAlert, X } from 'lucide-react'
import { formatHajjMoney, type HajjCurrency } from '@/lib/hajjCurrency'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import {
  NativeSheetCloseFooter,
  NativeSheetGrabber,
  useNativeSheetSwipe,
} from '@/components/ui/NativeBottomSheet'

export interface WhatsAppTemplatePelerin {
  prenom?: string | null
  nom_complet?: string | null
  telephone_pelerin?: string | null
  prix_package?: number | null
  total_paye?: number | null
  devise?: HajjCurrency | string | null
  campagne?: string | number | null
  hotel_mecque?: string | null
  hotel_medine?: string | null
  date_depart?: string | null
  document_url?: string | null
  photo_url?: string | null
}

interface WhatsAppTemplatesSheetProps {
  open: boolean
  onClose: () => void
  pelerin: WhatsAppTemplatePelerin | null
  agencyName?: string
}

function cleanPhoneForWhatsApp(raw?: string | null): string {
  if (!raw) return ''
  return raw.replace(/\D/g, '')
}

/**
 * Feuille basse de messages WhatsApp pré-rédigés 1-clic personnalisés
 * (rappel de solde, pièces manquantes, infos hôtel/vol, message libre).
 */
export default function WhatsAppTemplatesSheet({
  open,
  onClose,
  pelerin,
  agencyName = 'Votre agence',
}: WhatsAppTemplatesSheetProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useRegisterBackOverlay(open, onClose)
  useLockBodyScroll(open)
  const { sheetRef, backdropRef, grabberRef, closeWithAnimation, swipeHandlers } =
    useNativeSheetSwipe({ open, onClose })

  if (!mounted || !open || !pelerin) return null

  const phone = cleanPhoneForWhatsApp(pelerin.telephone_pelerin)
  const prenom = (pelerin.prenom || pelerin.nom_complet || 'Cher(e) pèlerin(e)').trim()
  const nomComplet = `${pelerin.prenom || ''} ${pelerin.nom_complet || ''}`.trim()
  const campagneStr = pelerin.campagne ? `Hajj ${pelerin.campagne}` : 'Hajj'
  const prix = Number(pelerin.prix_package || 0)
  const paye = Number(pelerin.total_paye || 0)
  const reste = Math.max(0, prix - paye)
  const devise = (pelerin.devise || 'FCFA') as HajjCurrency
  const resteLabel = formatHajjMoney(reste, devise)
  const payeLabel = formatHajjMoney(paye, devise)

  const missingItems: string[] = []
  if (!pelerin.document_url) missingItems.push('la copie de votre passeport')
  if (!pelerin.photo_url) missingItems.push("votre photo d'identité")
  const missingStr =
    missingItems.length > 0
      ? missingItems.join(' et ')
      : 'les pièces complémentaires de votre dossier'

  const hotelDetails = [
    pelerin.hotel_mecque ? `La Mecque : ${pelerin.hotel_mecque}` : null,
    pelerin.hotel_medine ? `Médine : ${pelerin.hotel_medine}` : null,
    pelerin.date_depart ? `Départ prévu : ${pelerin.date_depart}` : null,
  ]
    .filter(Boolean)
    .join('\n')

  const templates = [
    {
      id: 'solde',
      title: 'Rappel de solde',
      subtitle: reste > 0 ? `Reste à payer : ${resteLabel}` : 'Situation de paiement à jour',
      icon: Receipt,
      accent: 'bg-amber-50 text-amber-700 border-amber-200',
      text:
        reste > 0
          ? `Assalamou alaykoum ${prenom},\n\nNous vous contactons de la part de ${agencyName} concernant votre dossier ${campagneStr}.\n\n• Montant déjà versé : ${payeLabel}\n• Solde restant à régler : ${resteLabel}\n\nMerci de bien vouloir procéder au règlement afin de finaliser vos démarches dans les meilleurs délais.\nBarakAllahu fikoum.`
          : `Assalamou alaykoum ${prenom},\n\nNous vous confirmons que votre dossier ${campagneStr} auprès de ${agencyName} est entièrement soldé (${payeLabel}).\n\nMerci pour votre confiance.`,
    },
    {
      id: 'docs',
      title: 'Demande de passeport / photo',
      subtitle: `Réclamer ${missingStr}`,
      icon: ShieldAlert,
      accent: 'bg-blue-50 text-blue-700 border-blue-200',
      text: `Assalamou alaykoum ${prenom},\n\nPour finaliser votre inscription ${campagneStr} (${agencyName}), merci de nous envoyer sur WhatsApp ${missingStr} bien nette et lisible.\n\nDès réception, nous complétons votre dossier immédiatement.`,
    },
    {
      id: 'voyage',
      title: 'Confirmation Hôtels & Vol',
      subtitle: hotelDetails ? 'Avec vos hôtels / date de départ' : 'Information départ & hébergement',
      icon: Plane,
      accent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      text: `Assalamou alaykoum ${prenom},\n\nVoici le récapitulatif de votre séjour ${campagneStr} avec ${agencyName} :\n${hotelDetails || 'Votre affectation hôtelière et votre programme de vol vous seront communiqués très prochainement.'}\n\nNous restons à votre disposition pour toute question.`,
    },
    {
      id: 'libre',
      title: 'Message libre',
      subtitle: `Ouvrir la discussion avec ${nomComplet}`,
      icon: MessageCircle,
      accent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      text: `Assalamou alaykoum ${prenom}, `,
    },
  ]

  const openWhatsApp = (messageText: string) => {
    if (!phone) return
    hapticImpact('light')
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(messageText)}`
    window.open(url, '_blank', 'noopener,noreferrer')
    onClose()
  }

  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        ref={backdropRef}
        onClick={closeWithAnimation}
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150"
      />
      <div
        ref={sheetRef}
        {...swipeHandlers}
        onClick={(e) => e.stopPropagation()}
        style={{ willChange: 'transform' }}
        className="relative z-10 w-full sm:max-w-md bg-white rounded-t-[2rem] sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88dvh] animate-in slide-in-from-bottom duration-200"
      >
        <NativeSheetGrabber grabberRef={grabberRef} className="sm:hidden" />

        <div className="px-5 pt-2 pb-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-slate-900 truncate">
              WhatsApp rapide • {nomComplet}
            </h3>
            <p className="text-[11px] font-semibold text-slate-400 truncate">
              {pelerin.telephone_pelerin || 'Aucun numéro'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              hapticTap()
              closeWithAnimation()
            }}
            aria-label="Fermer"
            className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-2.5 overflow-y-auto overscroll-contain flex-1">
          {templates.map((tpl) => {
            const Icon = tpl.icon
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={!phone}
                onClick={() => openWhatsApp(tpl.text)}
                className="w-full p-3.5 rounded-2xl border border-slate-200/80 bg-white hover:bg-slate-50 active:scale-[0.99] text-left flex items-center gap-3 transition cursor-pointer disabled:opacity-50"
              >
                <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${tpl.accent}`}>
                  <Icon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-slate-900 truncate">{tpl.title}</p>
                  <p className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                    {tpl.subtitle}
                  </p>
                </div>
                <Send size={15} className="text-emerald-600 shrink-0" />
              </button>
            )
          })}
        </div>

        <NativeSheetCloseFooter onClose={closeWithAnimation} />
      </div>
    </div>,
    document.body
  )
}
