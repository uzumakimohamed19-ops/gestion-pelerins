import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdminClient } from '@/lib/pushServer'
import { computePilgrimTrackingCode } from '@/lib/hajjTracking'
import { parseFamilyMeta } from '@/lib/hajjFamily'
import { normalizeHajjCurrency } from '@/lib/hajjCurrency'

function maskPassport(raw?: string | null): string {
  const clean = (raw || '').trim()
  if (clean.length <= 4) return clean || '—'
  return `${clean.slice(0, 2)}${'•'.repeat(Math.max(2, clean.length - 4))}${clean.slice(-2)}`
}

/**
 * Endpoint public sécurisé de suivi pèlerin (#16) — strictement lecture seule,
 * verrouillé par le code cryptographique personnel à 6 caractères du pèlerin.
 * Ne renvoie JAMAIS les marges, dépenses agence ni aucun autre dossier.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      id?: string
      passport?: string
      code?: string
    } | null

    const cleanCode = (body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    const cleanId = (body?.id || '').trim()
    const cleanPassport = (body?.passport || '').trim().replace(/\s+/g, '').toUpperCase()

    if (!cleanCode || cleanCode.length !== 6) {
      return NextResponse.json(
        { error: 'Code d’accès invalide (6 caractères requis).' },
        { status: 400 }
      )
    }

    if (!cleanId && !cleanPassport) {
      return NextResponse.json(
        { error: 'Veuillez renseigner votre numéro de passeport ou utiliser votre lien privé.' },
        { status: 400 }
      )
    }

    const admin = getSupabaseAdminClient()
    if (!admin) {
      return NextResponse.json(
        { error: 'Service de suivi temporairement indisponible.' },
        { status: 503 }
      )
    }

    let matchedPelerin: any = null

    if (cleanId) {
      const { data, error } = await admin
        .from('pelerins')
        .select(
          `id, agence_id, prenom, nom_complet, num_passeport, campagne, nom_package,
           prix_package, total_paye, devise, document_url, photo_url,
           sur_plateforme_gouv, sur_plateforme_nusuk, visa_obtenu,
           date_depart, date_retour, hotel_mecque, hotel_medine,
           chambre_mecque_id, chambre_medine_id, notes, date_inscription`
        )
        .eq('id', cleanId)
        .maybeSingle()

      if (!error && data) {
        const expected = computePilgrimTrackingCode(String(data.id), data.num_passeport)
        if (expected === cleanCode) {
          matchedPelerin = data
        }
      }
    } else if (cleanPassport) {
      const { data: candidates, error } = await admin
        .from('pelerins')
        .select(
          `id, agence_id, prenom, nom_complet, num_passeport, campagne, nom_package,
           prix_package, total_paye, devise, document_url, photo_url,
           sur_plateforme_gouv, sur_plateforme_nusuk, visa_obtenu,
           date_depart, date_retour, hotel_mecque, hotel_medine,
           chambre_mecque_id, chambre_medine_id, notes, date_inscription`
        )
        .ilike('num_passeport', cleanPassport)
        .limit(10)

      if (!error && Array.isArray(candidates)) {
        matchedPelerin =
          candidates.find(
            (cand) => computePilgrimTrackingCode(String(cand.id), cand.num_passeport) === cleanCode
          ) || null
      }
    }

    if (!matchedPelerin) {
      return NextResponse.json(
        { error: 'Aucun dossier ne correspond à ce code d’accès. Vérifiez votre lien ou passeport.' },
        { status: 404 }
      )
    }

    // Chargement sécurisé des données publiques liées (agence, paiements du pèlerin, chambres)
    const [agenceRes, paymentsRes, chambreMecqueRes, chambreMedineRes] = await Promise.all([
      matchedPelerin.agence_id
        ? admin
            .from('agences')
            .select('nom_agence, telephone_agence, adresse_agence, logo_base64')
            .eq('id', matchedPelerin.agence_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      admin
        .from('pelerin_payments')
        .select('id, amount, payment_date, payment_mode')
        .eq('pelerin_id', matchedPelerin.id)
        .order('payment_date', { ascending: false }),
      matchedPelerin.chambre_mecque_id
        ? admin
            .from('chambres')
            .select('numero_chambre, capacite, hotels(nom)')
            .eq('id', matchedPelerin.chambre_mecque_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      matchedPelerin.chambre_medine_id
        ? admin
            .from('chambres')
            .select('numero_chambre, capacite, hotels(nom)')
            .eq('id', matchedPelerin.chambre_medine_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    const familyMeta = parseFamilyMeta(matchedPelerin.notes)
    const devise = normalizeHajjCurrency(matchedPelerin.devise)
    const prixPackage = Number(matchedPelerin.prix_package || 0)
    const totalPaye = Number(matchedPelerin.total_paye || 0)
    const resteAPayer = Math.max(0, prixPackage - totalPaye)

    const chMecque: any = chambreMecqueRes?.data
    const chMedine: any = chambreMedineRes?.data

    return NextResponse.json({
      agence: {
        nom: agenceRes?.data?.nom_agence || 'Votre Agence Hajj',
        telephone: agenceRes?.data?.telephone_agence || '',
        adresse: agenceRes?.data?.adresse_agence || '',
        logo: agenceRes?.data?.logo_base64 || null,
      },
      pelerin: {
        nomComplet: `${matchedPelerin.prenom || ''} ${matchedPelerin.nom_complet || ''}`.trim() || 'Pèlerin',
        passeportMasque: maskPassport(matchedPelerin.num_passeport),
        campagne: matchedPelerin.campagne || null,
        forfait: matchedPelerin.nom_package || 'Forfait Hajj',
        devise,
        prixPackage,
        totalPaye,
        resteAPayer,
        etapes: {
          dossierRecu: Boolean(matchedPelerin.document_url),
          photoValidee: Boolean(matchedPelerin.photo_url),
          inscritGouv: Boolean(matchedPelerin.sur_plateforme_gouv),
          inscritNusuk: Boolean(matchedPelerin.sur_plateforme_nusuk),
          visaObtenu: Boolean(matchedPelerin.visa_obtenu),
          soldeComplet: prixPackage > 0 && resteAPayer <= 0,
        },
        hebergement: {
          hotelMecque: chMecque?.hotels?.nom || matchedPelerin.hotel_mecque || null,
          chambreMecque: chMecque?.numero_chambre || null,
          hotelMedine: chMedine?.hotels?.nom || matchedPelerin.hotel_medine || null,
          chambreMedine: chMedine?.numero_chambre || null,
        },
        vol: {
          depart: matchedPelerin.date_depart || null,
          retour: matchedPelerin.date_retour || null,
        },
        famille: familyMeta?.groupName
          ? { groupe: familyMeta.groupName, relation: familyMeta.relation }
          : null,
        paiements: (paymentsRes?.data || []).map((pm: any) => ({
          id: pm.id,
          amount: Number(pm.amount || 0),
          date: pm.payment_date || null,
          mode: pm.payment_mode || 'ESPECES',
        })),
      },
    })
  } catch (err) {
    console.error('Erreur /api/suivi-pelerin:', err)
    return NextResponse.json(
      { error: 'Erreur lors de la consultation du dossier.' },
      { status: 500 }
    )
  }
}
