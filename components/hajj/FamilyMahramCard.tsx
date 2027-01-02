'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { usePowerSync } from '@powersync/react'
import { requireSupabaseRows, supabase } from '@/lib/supabase'
import {
  FAMILY_RELATIONS,
  getFamilyMembers,
  getMahramCheckStatus,
  listExistingFamilyGroups,
  mergeFamilyMetaIntoNotes,
  parseFamilyMeta,
  type FamilyRelation,
} from '@/lib/hajjFamily'
import { hapticError, hapticSuccess, hapticTap } from '@/lib/nativeHaptics'
import { nativeToast } from '@/lib/nativeFeedback'
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Loader2,
  Pencil,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'

export interface FamilyPelerinLite {
  id: string
  prenom?: string | null
  nom_complet?: string | null
  sexe?: string | null
  notes?: string | null
  campagne?: number | string | null
  chambre_mecque_id?: string | null
  chambre_medine_id?: string | null
}

interface FamilyMahramCardProps {
  pelerin: FamilyPelerinLite
  allPelerins: FamilyPelerinLite[]
  onNotesUpdated: (nextNotes: string) => void
}

/**
 * Bloc éditorial « Groupe Familial & Mahram » (#9) :
 * - Affiche le groupe familial, le lien de parenté, le Mahram lié et les autres membres du groupe.
 * - Signale discrètement l'absence de Mahram pour les pèlerines.
 * - Permet d'associer / modifier / dissocier directement (synchronisé Supabase + PowerSync hors-ligne).
 */
export default function FamilyMahramCard({
  pelerin,
  allPelerins,
  onNotesUpdated,
}: FamilyMahramCardProps) {
  const db = usePowerSync()
  const currentMeta = useMemo(() => parseFamilyMeta(pelerin.notes), [pelerin.notes])

  const sameCampaignPelerins = useMemo(() => {
    const camp = pelerin.campagne != null ? String(pelerin.campagne) : ''
    if (!camp) return allPelerins
    return allPelerins.filter((item) => !item.campagne || String(item.campagne) === camp)
  }, [allPelerins, pelerin.campagne])

  const familyMembers = useMemo(
    () => getFamilyMembers(pelerin, sameCampaignPelerins),
    [pelerin, sameCampaignPelerins]
  )

  const mahramStatus = useMemo(
    () => getMahramCheckStatus(pelerin, sameCampaignPelerins),
    [pelerin, sameCampaignPelerins]
  )

  const existingGroups = useMemo(
    () => listExistingFamilyGroups(sameCampaignPelerins),
    [sameCampaignPelerins]
  )

  const maleCandidates = useMemo(
    () =>
      sameCampaignPelerins
        .filter((item) => {
          if (item.id === pelerin.id) return false
          const g = (item.sexe || '').trim().toLowerCase()
          return !g || g.startsWith('h') || g.startsWith('m')
        })
        .sort((a, b) =>
          `${a.prenom || ''} ${a.nom_complet || ''}`.localeCompare(
            `${b.prenom || ''} ${b.nom_complet || ''}`,
            'fr'
          )
        ),
    [sameCampaignPelerins, pelerin.id]
  )

  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [groupName, setGroupName] = useState(currentMeta?.groupName || '')
  const [relation, setRelation] = useState<FamilyRelation>(currentMeta?.relation || 'Chef de famille')
  const [mahramId, setMahramId] = useState(currentMeta?.mahramId || '')
  const [mahramNameCustom, setMahramNameCustom] = useState(
    currentMeta?.mahramId ? '' : currentMeta?.mahramName || ''
  )

  const openEditor = () => {
    hapticTap()
    setGroupName(currentMeta?.groupName || '')
    setRelation(currentMeta?.relation || 'Chef de famille')
    setMahramId(currentMeta?.mahramId || '')
    setMahramNameCustom(currentMeta?.mahramId ? '' : currentMeta?.mahramName || '')
    setEditing(true)
  }

  const persistMeta = async (nextMeta: ReturnType<typeof parseFamilyMeta>) => {
    setSaving(true)
    try {
      const nextNotes = mergeFamilyMetaIntoNotes(pelerin.notes, nextMeta)
      try {
        const { data, error } = await supabase
          .from('pelerins')
          .update({ notes: nextNotes })
          .eq('id', pelerin.id)
          .select('id')
        requireSupabaseRows(data, error, 'mise à jour famille/Mahram')
      } catch (onlineErr) {
        // Hors-ligne : on persiste dans PowerSync SQLite
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          throw onlineErr
        }
      }

      await db.execute('UPDATE pelerins SET notes = ? WHERE id = ?', [nextNotes, pelerin.id])
      onNotesUpdated(nextNotes)
      setEditing(false)
      hapticSuccess()
      nativeToast(
        nextMeta ? 'Groupe familial & Mahram enregistrés' : 'Lien familial retiré',
        'success'
      )
    } catch (err: any) {
      hapticError()
      nativeToast(err?.message || 'Erreur lors de la sauvegarde', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleSave = async () => {
    const selectedMahram = maleCandidates.find((c) => c.id === mahramId)
    const resolvedMahramName = selectedMahram
      ? `${selectedMahram.prenom || ''} ${selectedMahram.nom_complet || ''}`.trim()
      : mahramNameCustom.trim() || undefined

    const cleanGroup = groupName.trim()
    if (!cleanGroup && !mahramId && !resolvedMahramName) {
      await persistMeta(null)
      return
    }

    await persistMeta({
      groupName: cleanGroup,
      relation,
      mahramId: selectedMahram?.id || undefined,
      mahramName: resolvedMahramName,
    })
  }

  const defaultFamilySuggestion = useMemo(() => {
    const last = (pelerin.nom_complet || '').trim().split(/\s+/)[0]
    return last ? `Famille ${last.toUpperCase()}` : ''
  }, [pelerin.nom_complet])

  return (
    <section className="bg-white dark:bg-[#161920] rounded-3xl md:rounded-2xl border border-slate-200/80 dark:border-[#242935] p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Users size={18} strokeWidth={1.65} className="text-blue-600 dark:text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F1F5F9] tracking-tight">
              Groupe familial & Mahram
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#9AA3B2] truncate">
              Regroupement hôtels, chambres et accompagnateur visa
            </p>
          </div>
        </div>

        {!editing && (
          <button
            type="button"
            onClick={openEditor}
            className="h-8 px-3 rounded-xl bg-slate-100 dark:bg-[#1E222B] hover:bg-slate-200/70 dark:hover:bg-[#252A36] text-slate-700 dark:text-[#CBD5E1] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <Pencil size={13} />
            <span>{currentMeta ? 'Modifier' : 'Configurer'}</span>
          </button>
        )}
      </div>

      {/* Statut Mahram discret pour les pèlerines */}
      {mahramStatus && !editing && (
        <div
          className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold ${
            mahramStatus.hasMahram
              ? 'bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'bg-amber-50/80 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            {mahramStatus.hasMahram ? (
              <ShieldCheck size={15} className="shrink-0" />
            ) : (
              <AlertTriangle size={15} className="shrink-0" />
            )}
            <span className="truncate">{mahramStatus.label}</span>
          </span>
          {!mahramStatus.hasMahram && (
            <button
              type="button"
              onClick={openEditor}
              className="text-[11px] font-bold underline underline-offset-2 shrink-0 cursor-pointer"
            >
              Lier
            </button>
          )}
        </div>
      )}

      {/* Mode lecture */}
      {!editing ? (
        currentMeta || familyMembers.length > 0 ? (
          <div className="space-y-3">
            {currentMeta && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <p className="text-[11px] text-slate-400 font-medium">Groupe familial</p>
                  <p className="font-bold text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                    {currentMeta.groupName || 'Non nommé'}
                    <span className="text-slate-400 font-medium"> · {currentMeta.relation}</span>
                  </p>
                </div>
                {(currentMeta.mahramName || currentMeta.mahramId) && (
                  <div>
                    <p className="text-[11px] text-slate-400 font-medium">Mahram / Accompagnateur</p>
                    {currentMeta.mahramId ? (
                      <Link
                        href={`/hajj/pelerin?id=${currentMeta.mahramId}`}
                        className="font-bold text-blue-600 dark:text-[#60A5FA] hover:underline inline-flex items-center gap-1 mt-0.5"
                      >
                        <span>{currentMeta.mahramName || 'Voir le profil'}</span>
                        <ChevronRight size={13} />
                      </Link>
                    ) : (
                      <p className="font-bold text-slate-900 dark:text-[#F1F5F9] mt-0.5">
                        {currentMeta.mahramName}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {familyMembers.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-[#222733] space-y-1.5">
                <p className="text-[11px] font-semibold text-slate-400">
                  Membres liés ({familyMembers.length})
                </p>
                <div className="divide-y divide-slate-100 dark:divide-[#222733]">
                  {familyMembers.map(({ pelerin: member, meta }) => {
                    const memberName = `${member.prenom || ''} ${member.nom_complet || ''}`.trim()
                    const hasRooms = Boolean(member.chambre_mecque_id || member.chambre_medine_id)
                    return (
                      <Link
                        key={member.id}
                        href={`/hajj/pelerin?id=${member.id}`}
                        className="py-2 flex items-center justify-between gap-2 group"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-800 dark:text-[#E2E8F0] group-hover:text-blue-600 truncate">
                            {memberName || 'Pèlerin'}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {meta?.relation || 'Membre lié'}
                            {hasRooms ? ' · Chambre attribuée' : ' · En attente de chambre'}
                          </p>
                        </div>
                        <ChevronRight size={14} className="text-slate-300 group-hover:text-blue-600 shrink-0" />
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-400 leading-relaxed">
            Aucun groupe familial ni Mahram lié pour le moment. Associez les membres d’une même
            famille pour faciliter la répartition des chambres à La Mecque et Médine.
          </p>
        )
      ) : (
        /* Mode édition propre et aéré */
        <div className="space-y-3.5 pt-1">
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1.5">
              Nom du groupe familial
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder={defaultFamilySuggestion || 'Ex : Famille KONÉ'}
              list="existing-family-groups-list"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] outline-none focus:border-blue-600"
            />
            <datalist id="existing-family-groups-list">
              {existingGroups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
            {existingGroups.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {existingGroups.slice(0, 5).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupName(g)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      groupName.trim().toLowerCase() === g.toLowerCase()
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#CBD5E1] hover:bg-slate-200/70'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                Lien dans le groupe
              </label>
              <select
                value={relation}
                onChange={(e) => setRelation(e.target.value as FamilyRelation)}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] outline-none focus:border-blue-600"
              >
                {FAMILY_RELATIONS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                Mahram (parmi les pèlerins)
              </label>
              <select
                value={mahramId}
                onChange={(e) => {
                  setMahramId(e.target.value)
                  if (e.target.value) setMahramNameCustom('')
                }}
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] outline-none focus:border-blue-600"
              >
                <option value="">— Aucun / Saisie libre —</option>
                {maleCandidates.map((cand) => (
                  <option key={cand.id} value={cand.id}>
                    {`${cand.prenom || ''} ${cand.nom_complet || ''}`.trim()}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!mahramId && (
            <div>
              <label className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                Ou nom du Mahram externe (optionnel)
              </label>
              <input
                type="text"
                value={mahramNameCustom}
                onChange={(e) => setMahramNameCustom(e.target.value)}
                placeholder="Ex : Moussa Traoré (Époux)"
                className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-[#1E222B] border border-slate-200 dark:border-[#2A303E] text-xs font-semibold text-slate-900 dark:text-[#F1F5F9] outline-none focus:border-blue-600"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {currentMeta ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => void persistMeta(null)}
                className="h-9 px-3 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 size={13} />
                <span>Retirer</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
                className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-[#1E222B] text-slate-600 dark:text-[#CBD5E1] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <X size={13} />
                <span>Annuler</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                <span>Enregistrer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
