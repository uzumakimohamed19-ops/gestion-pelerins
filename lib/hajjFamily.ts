export const FAMILY_RELATIONS = [
  'Chef de famille',
  'Épouse',
  'Époux',
  'Mère',
  'Père',
  'Fils',
  'Fille',
  'Frère',
  'Sœur',
  'Accompagnant',
] as const

export type FamilyRelation = (typeof FAMILY_RELATIONS)[number]

export interface FamilyGroupMeta {
  groupName: string
  relation: FamilyRelation
  mahramId?: string
  mahramName?: string
}

const TAG_REGEX = /\n?<!--AP_FAM:([\s\S]*?)-->/

/**
 * Extrait les métadonnées structurées Famille & Mahram stockées dans `pelerins.notes`
 * (100 % compatible PowerSync hors-ligne et Supabase sans migration SQL bloquante).
 */
export function parseFamilyMeta(notes?: string | null): FamilyGroupMeta | null {
  if (!notes || typeof notes !== 'string') return null
  const match = notes.match(TAG_REGEX)
  if (!match || !match[1]) return null
  try {
    const parsed = JSON.parse(match[1]) as Partial<FamilyGroupMeta>
    const groupName = (parsed.groupName || '').trim()
    const mahramId = (parsed.mahramId || '').trim() || undefined
    const mahramName = (parsed.mahramName || '').trim() || undefined
    if (!groupName && !mahramId && !mahramName) return null
    const relation = FAMILY_RELATIONS.includes(parsed.relation as FamilyRelation)
      ? (parsed.relation as FamilyRelation)
      : 'Accompagnant'
    return {
      groupName,
      relation,
      mahramId,
      mahramName,
    }
  } catch {
    return null
  }
}

/**
 * Retourne les notes libres d'un pèlerin en retirant le tag technique Famille/Mahram.
 */
export function stripFamilyMeta(notes?: string | null): string {
  if (!notes || typeof notes !== 'string') return ''
  return notes.replace(TAG_REGEX, '').trim()
}

/**
 * Fusionne des notes libres avec des métadonnées Famille & Mahram (ou supprime le tag si null/vide).
 */
export function mergeFamilyMetaIntoNotes(
  rawOrCleanNotes: string | null | undefined,
  meta: FamilyGroupMeta | null
): string {
  const cleanNotes = stripFamilyMeta(rawOrCleanNotes)
  if (!meta) return cleanNotes

  const normalizedGroup = (meta.groupName || '').trim()
  const normalizedMahramId = (meta.mahramId || '').trim() || undefined
  const normalizedMahramName = (meta.mahramName || '').trim() || undefined

  if (!normalizedGroup && !normalizedMahramId && !normalizedMahramName) {
    return cleanNotes
  }

  const payload: FamilyGroupMeta = {
    groupName: normalizedGroup,
    relation: FAMILY_RELATIONS.includes(meta.relation) ? meta.relation : 'Accompagnant',
    ...(normalizedMahramId ? { mahramId: normalizedMahramId } : {}),
    ...(normalizedMahramName ? { mahramName: normalizedMahramName } : {}),
  }

  const tag = `<!--AP_FAM:${JSON.stringify(payload)}-->`
  return cleanNotes ? `${cleanNotes}\n${tag}` : tag
}

/**
 * Liste tous les noms de groupes familiaux déjà utilisés (triés alphabétiquement).
 */
export function listExistingFamilyGroups(
  pelerins: Array<{ notes?: string | null }>
): string[] {
  const set = new Set<string>()
  for (const p of pelerins) {
    const meta = parseFamilyMeta(p.notes)
    if (meta?.groupName) {
      set.add(meta.groupName)
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'))
}

/**
 * Retourne tous les autres membres appartenant au même groupe familial (ou liés comme Mahram).
 */
export function getFamilyMembers<
  T extends { id: string; notes?: string | null }
>(
  current: T,
  allPelerins: T[]
): Array<{ pelerin: T; meta: FamilyGroupMeta | null }> {
  const currentMeta = parseFamilyMeta(current.notes)
  const groupNorm = currentMeta?.groupName?.trim().toLowerCase() || ''
  const mahramId = currentMeta?.mahramId || ''

  const results: Array<{ pelerin: T; meta: FamilyGroupMeta | null }> = []
  const seen = new Set<string>([current.id])

  for (const candidate of allPelerins) {
    if (seen.has(candidate.id)) continue
    const candMeta = parseFamilyMeta(candidate.notes)
    const candGroupNorm = candMeta?.groupName?.trim().toLowerCase() || ''

    const sameGroup = Boolean(groupNorm && candGroupNorm && candGroupNorm === groupNorm)
    const isLinkedMahram = Boolean(mahramId && candidate.id === mahramId)
    const pointsToCurrentAsMahram = Boolean(candMeta?.mahramId && candMeta.mahramId === current.id)

    if (sameGroup || isLinkedMahram || pointsToCurrentAsMahram) {
      seen.add(candidate.id)
      results.push({ pelerin: candidate, meta: candMeta })
    }
  }

  return results
}

/**
 * Vérifie la présence d'un Mahram ou d'un groupe familial pour une pèlerine (règle logistique Hajj).
 */
export function getMahramCheckStatus(
  pelerin: { sexe?: string | null; notes?: string | null },
  allPelerins: Array<{ id: string; sexe?: string | null; notes?: string | null }>
): { hasMahram: boolean; label: string } | null {
  const g = (pelerin.sexe || '').trim().toLowerCase()
  const isFemale = g.startsWith('f')
  if (!isFemale) return null

  const meta = parseFamilyMeta(pelerin.notes)
  if (meta?.mahramName || meta?.mahramId) {
    return {
      hasMahram: true,
      label: meta.mahramName ? `Mahram : ${meta.mahramName}` : 'Mahram lié',
    }
  }

  if (meta?.groupName) {
    const groupNorm = meta.groupName.trim().toLowerCase()
    const hasMaleInGroup = allPelerins.some((other) => {
      const og = (other.sexe || '').trim().toLowerCase()
      if (!og.startsWith('h') && !og.startsWith('m')) return false
      const om = parseFamilyMeta(other.notes)
      return om?.groupName?.trim().toLowerCase() === groupNorm
    })
    if (hasMaleInGroup) {
      return {
        hasMahram: true,
        label: `Accompagnée (${meta.groupName})`,
      }
    }
  }

  return {
    hasMahram: false,
    label: 'Mahram non renseigné',
  }
}
