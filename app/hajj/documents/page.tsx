'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase, getUser } from '@/lib/supabase'
import { cacheFirstFetch } from '@/lib/cacheFirst'
import { nativeConfirm, nativeToast } from '@/lib/nativeFeedback'
import { compressImageForUpload } from '@/lib/imageUploadCompressor'
import { hapticImpact, hapticTap } from '@/lib/nativeHaptics'
import { useLockBodyScroll } from '@/lib/nativeScrollLock'
import { useRegisterBackOverlay } from '@/lib/nativeOverlayStack'
import { useScrolledTopBar } from '@/lib/useScrolledTopBar'
import { NativeSheetGrabber, useNativeSheetSwipe } from '@/components/ui/NativeBottomSheet'
import { SlidingSegmentedControl } from '@/components/ui/SlidingSegmentedControl'
import { ArchitecturalEmptyState } from '@/components/ui/ArchitecturalEmptyState'
import {
  FileText,
  Upload,
  Trash2,
  FolderPlus,
  Loader2,
  CheckCircle2,
  ExternalLink,
  Building2,
  X,
  Search,
  ShieldCheck,
  FolderLock,
  Plus,
  Calendar,
  ArrowLeft,
  ChevronRight,
} from 'lucide-react'
import { AdminSealIcon, VisaPassportOpenIcon } from '@/components/icons/HajjNavIcons'
import {
  CalendarFluxIcon,
  DocPdfIcon,
  GovDomeIcon,
  SealVerifiedIcon,
} from '@/components/icons/HajjPilgrimsIcons'

const VAULT_CATEGORIES = [
  { id: 'Tous', label: 'Tous' },
  { id: 'Passeports', label: 'Passeports' },
  { id: 'Billets', label: 'Billets' },
  { id: 'Factures', label: 'Factures' },
  { id: 'Visas', label: 'Visas' },
  { id: 'Autres', label: 'Autres' },
] as const

export default function PageDocuments() {
  const mobileTopScrolled = useScrolledTopBar(24)

  // États Globaux
  const [activeTab, setActiveTab] = useState<'admin_req' | 'internal_vault'>('admin_req')
  const [sections, setSections] = useState<any[]>([])
  const [userProfile, setUserProfile] = useState<any>(null)
  const [agences, setAgences] = useState<any[]>([])
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // États Admin Général
  const [newSectionName, setNewSectionName] = useState('')
  const [creatingSection, setCreatingSection] = useState(false)
  const [viewingSection, setViewingSection] = useState<any>(null)
  const [allAgenciesDocs, setAllAgenciesDocs] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [uploadingId, setUploadingId] = useState<string | null>(null)

  // États Coffre-fort Interne Agence
  const [internalDocs, setInternalDocs] = useState<any[]>([])
  const [searchInternal, setSearchInternal] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('Tous')
  const [uploadingInternal, setUploadingInternal] = useState(false)
  const [customCategory, setCustomCategory] = useState('Passeports')
  const [vaultAddSheetOpen, setVaultAddSheetOpen] = useState(false)

  useRegisterBackOverlay(vaultAddSheetOpen, () => setVaultAddSheetOpen(false))
  useLockBodyScroll(vaultAddSheetOpen)

  const vaultSheetSwipe = useNativeSheetSwipe({
    open: vaultAddSheetOpen,
    onClose: () => setVaultAddSheetOpen(false),
  })

  useEffect(() => {
    fetchData()
  }, [])

  async function fetchData() {
    setLoading(true)
    const { data: { user } } = await getUser()
    if (!user) {
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*, agences(nom_agence)')
      .eq('id', user.id)
      .single()
    if (!profile) {
      setLoading(false)
      return
    }

    const cacheKey = `documents_page_${profile.role}_${profile.agence_id ?? 'none'}`

    await cacheFirstFetch<any>({
      cacheKey,
      setLoading,
      fetchRemote: async () => {
        const { data: secs, error: secsError } = await supabase
          .from('types_documents')
          .select('*')
          .order('created_at', { ascending: true })
        if (secsError) return undefined

        const payload: any = {
          profile,
          sections: secs || [],
          agences: [],
          allAgenciesDocs: [],
          uploadedFiles: [],
          internalDocs: [],
        }

        if (profile.role === 'admin') {
          const { data: ags, error: agsError } = await supabase
            .from('agences')
            .select('*')
            .order('nom_agence', { ascending: true })
          if (agsError) return undefined
          payload.agences = ags || []

          const { data: allFiles, error: allFilesError } = await supabase
            .from('documents_agence_files')
            .select('*, agences(nom_agence)')
          if (allFilesError) return undefined
          payload.allAgenciesDocs = allFiles || []
        } else if (profile.agence_id) {
          const { data: files, error: filesError } = await supabase
            .from('documents_agence_files')
            .select('*')
            .eq('agence_id', profile.agence_id)
          if (filesError) return undefined
          payload.uploadedFiles = files || []

          const { data: intFiles, error: intFilesError } = await supabase
            .from('documents_internes_agence')
            .select('*')
            .eq('agence_id', profile.agence_id)
            .order('created_at', { ascending: false })
          if (intFilesError) return undefined
          payload.internalDocs = intFiles || []
        }

        return payload
      },
      onCache: (cache) => {
        setUserProfile(cache.profile)
        setSections(cache.sections)
        setAgences(cache.agences)
        setAllAgenciesDocs(cache.allAgenciesDocs)
        setUploadedFiles(cache.uploadedFiles)
        setInternalDocs(cache.internalDocs)
      },
      onRemote: (cache) => {
        setUserProfile(cache.profile)
        setSections(cache.sections)
        setAgences(cache.agences)
        setAllAgenciesDocs(cache.allAgenciesDocs)
        setUploadedFiles(cache.uploadedFiles)
        setInternalDocs(cache.internalDocs)
      },
    })
  }

  async function createSection() {
    if (!newSectionName.trim() || creatingSection) return
    setCreatingSection(true)
    const { error } = await supabase
      .from('types_documents')
      .insert([{ nom_section: newSectionName.trim() }])
    setCreatingSection(false)
    if (error) {
      nativeToast('Erreur lors de la création', 'error')
    } else {
      setNewSectionName('')
      nativeToast('Exigence ajoutée avec succès', 'success')
      fetchData()
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>, sectionId: string) {
    const rawFile = e.target.files?.[0]
    e.target.value = ''
    if (!rawFile || !userProfile?.agence_id) return
    setUploadingId(sectionId)
    try {
      const file = await compressImageForUpload(rawFile)
      const fileExt = file.name.split('.').pop()
      const fileName = `${Date.now()}.${fileExt}`
      const filePath = `officiels/${userProfile.agence_id}/${sectionId}/${fileName}`

      const { error: storageError } = await supabase.storage
        .from('documents_agences')
        .upload(filePath, file)
      if (storageError) throw storageError

      const { error: dbError } = await supabase.from('documents_agence_files').insert([
        {
          agence_id: userProfile.agence_id,
          type_doc_id: sectionId,
          file_url: filePath,
          file_name: file.name,
        },
      ])
      if (dbError) throw dbError
      nativeToast('Document envoyé avec succès', 'success')
      fetchData()
    } catch (error: any) {
      nativeToast('Erreur : ' + (error?.message || 'envoi impossible'), 'error')
    } finally {
      setUploadingId(null)
    }
  }

  async function handleUploadInternal(e: React.ChangeEvent<HTMLInputElement>) {
    const rawFile = e.target.files?.[0]
    e.target.value = ''
    if (!rawFile || !userProfile?.agence_id) return
    setUploadingInternal(true)
    try {
      const file = await compressImageForUpload(rawFile)
      const fileExt = file.name.split('.').pop()
      const fileName = `${Date.now()}.${fileExt}`
      const filePath = `internes/${userProfile.agence_id}/${customCategory}/${fileName}`

      const { error: storageError } = await supabase.storage
        .from('documents_agences')
        .upload(filePath, file)
      if (storageError) throw storageError

      const { error: dbError } = await supabase.from('documents_internes_agence').insert([
        {
          agence_id: userProfile.agence_id,
          nom_fichier: file.name,
          url_stockage: filePath,
          categorie: customCategory,
        },
      ])
      if (dbError) throw dbError
      setVaultAddSheetOpen(false)
      nativeToast('Document archivé dans le coffre-fort', 'success')
      fetchData()
    } catch (error: any) {
      nativeToast('Erreur coffre-fort : ' + (error?.message || 'envoi impossible'), 'error')
    } finally {
      setUploadingInternal(false)
    }
  }

  async function deleteInternalDoc(docId: string, filePath: string) {
    const ok = await nativeConfirm({
      title: 'Supprimer le document',
      message: 'Voulez-vous vraiment supprimer ce document de vos archives ?',
      confirmLabel: 'Supprimer',
      danger: true,
    })
    if (!ok) return
    try {
      await supabase.storage.from('documents_agences').remove([filePath])
      await supabase.from('documents_internes_agence').delete().eq('id', docId)
      nativeToast('Document supprimé', 'success')
      fetchData()
    } catch (error: any) {
      nativeToast('Erreur suppression : ' + (error?.message || 'impossible'), 'error')
    }
  }

  const openPublicFile = (filePath: string) => {
    hapticTap()
    const url = supabase.storage.from('documents_agences').getPublicUrl(filePath).data.publicUrl
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const isAdmin = userProfile?.role === 'admin'

  const filteredAgences = useMemo(
    () =>
      agences.filter((agence) =>
        (agence.nom_agence || '').toLowerCase().includes(searchTerm.toLowerCase())
      ),
    [agences, searchTerm]
  )

  const filteredInternalDocs = useMemo(
    () =>
      internalDocs.filter((doc) => {
        const matchesSearch = (doc.nom_fichier || '')
          .toLowerCase()
          .includes(searchInternal.toLowerCase())
        const matchesCategory =
          selectedCategory === 'Tous' || doc.categorie === selectedCategory
        return matchesSearch && matchesCategory
      }),
    [internalDocs, searchInternal, selectedCategory]
  )

  const completedRequiredCount = useMemo(
    () => sections.filter((s) => uploadedFiles.some((f) => f.type_doc_id === s.id)).length,
    [sections, uploadedFiles]
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 px-5 pt-6 pb-28 max-w-[1180px] mx-auto space-y-4">
        <div className="h-8 w-44 rounded-xl ap-skeleton" />
        <div className="h-11 w-full rounded-2xl ap-skeleton" />
        <div className="space-y-3 pt-2">
          <div className="h-20 w-full rounded-2xl ap-skeleton" />
          <div className="h-20 w-full rounded-2xl ap-skeleton" />
          <div className="h-20 w-full rounded-2xl ap-skeleton" />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-28 md:pb-14">
      {/* 📱 EN-TÊTE FLOTTANT MOBILE (style iOS : icônes seules au défilement) */}
      <div
        className={`md:hidden px-5 py-3 sticky top-0 z-40 transition-colors duration-200 ${
          mobileTopScrolled
            ? 'bg-transparent dark:bg-transparent border-b border-transparent pointer-events-none'
            : 'bg-white border-b border-slate-100'
        }`}
      >
        <div className="flex items-center justify-between gap-3 min-h-[42px]">
          {viewingSection ? (
            <button
              type="button"
              onClick={() => {
                hapticTap()
                setViewingSection(null)
                setSearchTerm('')
              }}
              aria-label="Retour"
              className={`w-10 h-10 rounded-full flex items-center justify-center active:scale-90 transition-all shrink-0 pointer-events-auto cursor-pointer ${
                mobileTopScrolled ? 'ap-float-icon' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <ArrowLeft size={18} />
            </button>
          ) : null}

          <div
            className={`min-w-0 flex-1 transition-all duration-200 ${
              mobileTopScrolled
                ? 'opacity-0 -translate-y-1.5 pointer-events-none'
                : 'opacity-100 translate-y-0'
            }`}
          >
            <h1 className="text-2xl font-black text-blue-600 tracking-tight leading-none truncate">
              {viewingSection ? viewingSection.nom_section : 'Documents'}
            </h1>
            <p className="text-xs font-semibold text-slate-400 mt-1 truncate">
              {isAdmin
                ? 'Direction Générale Centrale'
                : userProfile?.agences?.nom_agence || 'Classement numérique'}
            </p>
          </div>

          {!isAdmin && !viewingSection && activeTab === 'internal_vault' && (
            <button
              type="button"
              onClick={() => {
                hapticImpact('light')
                setVaultAddSheetOpen(true)
              }}
              aria-label="Ajouter un document"
              className={`h-10 rounded-full text-xs font-black flex items-center justify-center gap-1.5 active:scale-95 transition-all shrink-0 pointer-events-auto cursor-pointer ${
                mobileTopScrolled
                  ? 'w-10 ap-float-icon-primary'
                  : 'px-3.5 bg-slate-900 text-white'
              }`}
            >
              <Plus size={16} strokeWidth={2.5} />
              {!mobileTopScrolled && <span>Ajouter</span>}
            </button>
          )}
        </div>
      </div>

      {/* 💻 + 📱 CONTENEUR CENTRÉ MULTINATIONAL (max-w-[1180px]) */}
      <div className="max-w-[1180px] mx-auto px-5 md:px-8 pt-4 md:pt-7 space-y-5">
        {/* EN-TÊTE PC SOBRE */}
        <div className="hidden md:flex items-center justify-between gap-4 pb-2">
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              {viewingSection ? viewingSection.nom_section : 'Documents & Archives'}
            </h1>
            <p className="text-xs font-semibold text-slate-500 mt-0.5 flex items-center gap-1.5">
              {isAdmin ? (
                <>
                  <AdminSealIcon size={15} className="text-blue-600" />
                  <span>Direction Générale Centrale • {sections.length} exigence(s)</span>
                </>
              ) : (
                <>
                  <GovDomeIcon size={15} className="text-blue-600" />
                  <span>
                    {userProfile?.agences?.nom_agence || 'Espace Agence'} • {completedRequiredCount}/{sections.length} pièces officielles
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {viewingSection ? (
              <button
                type="button"
                onClick={() => {
                  setViewingSection(null)
                  setSearchTerm('')
                }}
                className="h-10 px-4 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <ArrowLeft size={15} />
                <span>Retour aux sections</span>
              </button>
            ) : !isAdmin ? (
              <>
                <SlidingSegmentedControl
                  value={activeTab}
                  onChange={(v) => setActiveTab(v)}
                  options={[
                    { value: 'admin_req', label: 'Pièces requises', badge: sections.length },
                    { value: 'internal_vault', label: 'Coffre-fort', badge: internalDocs.length },
                  ]}
                />
                {activeTab === 'internal_vault' && (
                  <button
                    type="button"
                    onClick={() => setVaultAddSheetOpen(true)}
                    className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Plus size={15} />
                    <span>Archiver</span>
                  </button>
                )}
              </>
            ) : null}
          </div>
        </div>

        {/* ONGLETS SEGMENTÉS MOBILE (curseur glissant GPU) */}
        {!viewingSection && !isAdmin && (
          <div className="md:hidden">
            <SlidingSegmentedControl
              className="w-full"
              value={activeTab}
              onChange={(v) => setActiveTab(v)}
              options={[
                { value: 'admin_req', label: 'Pièces requises', badge: sections.length },
                { value: 'internal_vault', label: 'Coffre-fort', badge: internalDocs.length },
              ]}
            />
          </div>
        )}

        {/* ── VUE ADMIN : SUIVI DES DÉPÔTS PAR AGENCE ── */}
        {viewingSection ? (
          <div className="space-y-4">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="search"
                placeholder="Rechercher une agence…"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-11 pl-10 pr-4 bg-white border border-slate-200/80 rounded-2xl text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 transition"
              />
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden divide-y divide-slate-100">
              {filteredAgences.length === 0 ? (
                <ArchitecturalEmptyState
                  kind="documents"
                  compact
                  title="Aucune agence trouvée"
                  description="Essayez un autre nom d'agence."
                />
              ) : (
                filteredAgences.map((agence) => {
                  const file = allAgenciesDocs.find(
                    (f) => f.agence_id === agence.id && f.type_doc_id === viewingSection.id
                  )
                  return (
                    <div
                      key={agence.id}
                      className="px-4 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            file ? 'bg-blue-600' : 'bg-slate-300'
                          }`}
                        />
                        <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">
                          {agence.nom_agence}
                        </span>
                      </div>

                      {file ? (
                        <button
                          type="button"
                          onClick={() => openPublicFile(file.file_url)}
                          className="h-8 px-3 rounded-xl bg-slate-900 hover:bg-blue-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                        >
                          <ExternalLink size={12} />
                          <span>Ouvrir</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400 shrink-0">
                          En attente
                        </span>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        ) : activeTab === 'admin_req' ? (
          /* ── ONGLET 1 : PIÈCES OFFICIELLES REQUISES ── */
          <div className="space-y-4">
            {/* Barre de progression sobre (Agence) */}
            {!isAdmin && sections.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                    <span className="text-slate-700">Dossier administratif</span>
                    <span className="text-blue-600 tabular-nums font-black">
                      {completedRequiredCount} / {sections.length} transmis
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-300"
                      style={{
                        width: `${Math.round((completedRequiredCount / Math.max(1, sections.length)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Création d'une exigence (Admin) */}
            {isAdmin && (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row gap-2.5">
                <input
                  value={newSectionName}
                  onChange={(e) => setNewSectionName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && createSection()}
                  placeholder="Nouveau document officiel à exiger (ex: Agrément IATA…)"
                  className="flex-1 h-11 px-4 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-blue-600"
                />
                <button
                  type="button"
                  onClick={createSection}
                  disabled={!newSectionName.trim() || creatingSection}
                  className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 transition cursor-pointer shrink-0"
                >
                  {creatingSection ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FolderPlus size={15} />
                  )}
                  <span>Ajouter</span>
                </button>
              </div>
            )}

            {/* Liste unifiée sans cartes lourdes */}
            {sections.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80">
                <ArchitecturalEmptyState
                  kind="documents"
                  title="Aucune pièce demandée"
                  description="Les documents officiels exigés par l'administration apparaîtront ici."
                />
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden divide-y divide-slate-100">
                {sections.map((section) => {
                  const existingFile = uploadedFiles.find((f) => f.type_doc_id === section.id)
                  const isUploading = uploadingId === section.id

                  return (
                    <div
                      key={section.id}
                      className="px-4 py-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                            existingFile
                              ? 'bg-blue-50 border-blue-100 text-blue-600'
                              : 'bg-slate-50 border-slate-200/70 text-slate-500'
                          }`}
                        >
                          {existingFile ? <SealVerifiedIcon size={19} /> : <DocPdfIcon size={19} />}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {section.nom_section}
                          </p>
                          <p className="text-xs text-slate-400 truncate mt-0.5">
                            {existingFile ? existingFile.file_name : 'Pièce officielle requise'}
                          </p>
                        </div>
                      </div>

                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => {
                            hapticTap()
                            setViewingSection(section)
                          }}
                          className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                        >
                          <span>Suivi</span>
                          <ChevronRight size={14} />
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {existingFile && (
                            <button
                              type="button"
                              onClick={() => openPublicFile(existingFile.file_url)}
                              aria-label="Voir le fichier"
                              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200/70 text-slate-700 flex items-center justify-center active:scale-90 transition cursor-pointer"
                            >
                              <ExternalLink size={15} />
                            </button>
                          )}
                          <label
                            className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition ${
                              existingFile
                                ? 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            } ${uploadingId !== null ? 'opacity-50 pointer-events-none' : ''}`}
                          >
                            {isUploading ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Upload size={14} />
                            )}
                            <span>{existingFile ? 'Remplacer' : 'Envoyer'}</span>
                            <input
                              type="file"
                              className="hidden"
                              onChange={(e) => handleUpload(e, section.id)}
                              disabled={uploadingId !== null}
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          /* ── ONGLET 2 : COFFRE-FORT INTERNE AGENCE ── */
          <div className="space-y-4">
            {/* Recherche + filtres catégorie en pilules horizontales fluides */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
                <input
                  type="search"
                  placeholder="Rechercher dans le coffre-fort…"
                  value={searchInternal}
                  onChange={(e) => setSearchInternal(e.target.value)}
                  className="w-full h-11 pl-10 pr-9 bg-white border border-slate-200/80 rounded-2xl text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 transition"
                />
                {searchInternal && (
                  <button
                    type="button"
                    onClick={() => setSearchInternal('')}
                    aria-label="Effacer"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {VAULT_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        hapticTap()
                        setSelectedCategory(cat.id)
                      }}
                      className={`h-8 px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition active:scale-95 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200/80 text-slate-600'
                      }`}
                    >
                      {cat.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Liste épurée des archives */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
              {filteredInternalDocs.length === 0 ? (
                <ArchitecturalEmptyState
                  kind="documents"
                  title="Coffre-fort vide"
                  description="Archivez vos passeports, billets, factures ou visas en toute confidentialité."
                  actionLabel="Ajouter un document"
                  onAction={() => setVaultAddSheetOpen(true)}
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredInternalDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div
                        onClick={() => openPublicFile(doc.url_stockage)}
                        className="flex items-center gap-3.5 min-w-0 flex-1 cursor-pointer"
                      >
                        <VisaPassportOpenIcon size={20} className="text-blue-600 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {doc.nom_fichier}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400 font-semibold mt-0.5">
                            <span className="text-slate-600">{doc.categorie}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <CalendarFluxIcon size={12} />
                              {new Date(doc.created_at).toLocaleDateString('fr-FR')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openPublicFile(doc.url_stockage)}
                          aria-label="Ouvrir"
                          className="p-2 rounded-lg hover:bg-blue-50 text-slate-600 hover:text-blue-600 flex items-center justify-center active:scale-90 transition cursor-pointer"
                        >
                          <ExternalLink size={16} strokeWidth={1.65} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteInternalDoc(doc.id, doc.url_stockage)}
                          aria-label="Supprimer"
                          className="p-2 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center active:scale-90 transition cursor-pointer"
                        >
                          <Trash2 size={16} strokeWidth={1.65} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 📱 TIROIR 60 FPS GPU : AJOUTER UN DOCUMENT AU COFFRE-FORT */}
      {vaultAddSheetOpen && (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            ref={vaultSheetSwipe.backdropRef}
            onClick={vaultSheetSwipe.closeWithAnimation}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150"
          />
          <div
            ref={vaultSheetSwipe.sheetRef}
            {...vaultSheetSwipe.swipeHandlers}
            onClick={(e) => e.stopPropagation()}
            style={{ willChange: 'transform' }}
            className="relative z-10 w-full sm:max-w-md bg-white rounded-t-[2rem] sm:rounded-3xl border-t sm:border border-slate-200/80 shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
          >
            <NativeSheetGrabber grabberRef={vaultSheetSwipe.grabberRef} className="sm:hidden" />

            <div
              data-sheet-handle="true"
              className="px-5 pt-1 sm:pt-5 pb-3.5 border-b border-slate-100 flex items-center justify-between gap-2"
            >
              <div>
                <h3 className="text-base font-black text-slate-900">Archiver un document</h3>
                <p className="text-xs font-semibold text-slate-400 mt-0.5">
                  Stockage privé réservé à votre agence
                </p>
              </div>
              <button
                type="button"
                onClick={vaultSheetSwipe.closeWithAnimation}
                aria-label="Fermer"
                className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-2">
                  Catégorie
                </p>
                <div className="flex flex-wrap gap-2">
                  {VAULT_CATEGORIES.filter((c) => c.id !== 'Tous').map((cat) => {
                    const active = customCategory === cat.id
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          hapticTap()
                          setCustomCategory(cat.id)
                        }}
                        className={`h-9 px-3.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                        }`}
                      >
                        {cat.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <label
                className={`w-full h-28 rounded-2xl border-2 border-dashed border-slate-200 hover:border-blue-500 bg-slate-50/70 flex flex-col items-center justify-center gap-2 cursor-pointer transition ${
                  uploadingInternal ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                {uploadingInternal ? (
                  <>
                    <Loader2 size={22} className="animate-spin text-blue-600" />
                    <span className="text-xs font-bold text-slate-600">Envoi sécurisé…</span>
                  </>
                ) : (
                  <>
                    <Upload size={22} className="text-blue-600" />
                    <span className="text-xs font-black text-slate-800">
                      Choisir un fichier (PDF, Photo…)
                    </span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Classé dans « {customCategory} »
                    </span>
                  </>
                )}
                <input
                  type="file"
                  className="hidden"
                  onChange={handleUploadInternal}
                  disabled={uploadingInternal}
                />
              </label>
            </div>

            <div
              className="px-5 pt-2 border-t border-slate-100 bg-white"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              <button
                type="button"
                onClick={vaultSheetSwipe.closeWithAnimation}
                className="w-full h-11 rounded-2xl bg-slate-100 border border-slate-200/70 text-slate-700 font-bold text-xs inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition cursor-pointer"
              >
                <X size={15} />
                <span>Fermer</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
