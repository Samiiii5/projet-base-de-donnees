import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CalendarPlus,
  ClipboardList,
  FileText,
  NotebookPen,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { api } from '../lib/api'
import { formatTime } from '../lib/format'
import {
  CloisonnementBanner,
  EmptyState,
  JourneyStepper,
  LoadingState,
  Modal,
  PageHeader,
  ProtectionBadge,
  SiteBadge,
  StatCard,
  StatusBadge,
} from '../components/ui'

const EMPTY_PATIENT = {
  nom: '',
  prenoms: '',
  date_naissance: '',
  age: '',
  sexe: 'M',
  profession: '',
  service_personnel: '',
  en_cours_scolarisation: true,
  nationalite: 'Ivoirienne',
  residence_habituelle: '',
  residence_actuelle: '',
  statut_conjugal: 'Célibataire',
  categorie_patient: 'Étudiant',
  type_population: 'Interne INP-HB',
  contacts: '',
  protection_sociale: 'CMU',
  groupe_sanguin_rhesus: 'Inconnu',
  personne_urgence_nom_contact: '',
  matricule_ou_carte_etudiant: '',
  ecole_departement_classe: '',
}

export function AccueilView({ user, referentiels, notify }) {
  const [centreFilter, setCentreFilter] = useState(user.id_centre ? String(user.id_centre) : 'all')
  const [statutFilter, setStatutFilter] = useState('TOUS')
  const [visites, setVisites] = useState([])
  const [loading, setLoading] = useState(true)

  // Recherche anti-doublon instantanée
  const [searchTerm, setSearchTerm] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  // Modales Patient & Nouvelle Visite
  const [patientModalOpen, setPatientModalOpen] = useState(false)
  const [patientForm, setPatientForm] = useState(EMPTY_PATIENT)
  const [dupWarning, setDupWarning] = useState(null)
  const [savingPatient, setSavingPatient] = useState(false)

  const [visiteModalOpen, setVisiteModalOpen] = useState(false)
  const [selectedPatient, setSelectedPatient] = useState(null)
  const [visiteForm, setVisiteForm] = useState({
    id_centre: user.id_centre || 1,
    mode_entree: 'Venue directe',
    type_visite: 'Consultant',
    service_orientation: 'Médecine Générale',
    motif: '',
    type_examen_direct: '',
    specialite_labo: 'Parasitologie',
  })
  const [savingVisite, setSavingVisite] = useState(false)

  const loadVisites = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (centreFilter) params.set('centre', centreFilter)
      if (statutFilter !== 'TOUS') params.set('statut', statutFilter)
      const data = await api.get(`/visites/?${params.toString()}`)
      setVisites(data)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [centreFilter, statutFilter, notify])

  useEffect(() => {
    loadVisites()
  }, [loadVisites])

  // Debounced instant anti-doublon search
  useEffect(() => {
    const q = searchTerm.trim()
    if (!q) {
      setSearchResults([])
      setHasSearched(false)
      return
    }
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await api.get(`/patients/search/?q=${encodeURIComponent(q)}`)
        setSearchResults(res)
        setHasSearched(true)
      } catch (err) {
        notify(err.message, 'error')
      } finally {
        setSearching(false)
      }
    }, 220)
    return () => clearTimeout(timer)
  }, [searchTerm, notify])

  const openNewVisiteFor = (patient) => {
    setSelectedPatient(patient)
    setVisiteForm({
      id_centre: user.id_centre || referentiels?.centres?.[0]?.id_centre || 1,
      mode_entree: 'Venue directe',
      type_visite: 'Consultant',
      service_orientation: 'Médecine Générale',
      motif: '',
      type_examen_direct: '',
      specialite_labo: 'Parasitologie',
    })
    setVisiteModalOpen(true)
  }

  const handleSavePatient = async (e, forceCreation = false) => {
    e?.preventDefault()
    setSavingPatient(true)
    setDupWarning(null)
    try {
      const payload = {
        ...patientForm,
        age: Number(patientForm.age || 0),
        date_naissance: patientForm.date_naissance || null,
        force_creation: forceCreation,
      }
      const created = await api.post('/patients/', payload)
      notify(`Dossier ${created.code_dossier} créé pour ${created.nom} ${created.prenoms}.`)
      setPatientModalOpen(false)
      setPatientForm(EMPTY_PATIENT)
      openNewVisiteFor(created)
    } catch (err) {
      if (err.status === 409 && err.data?.doublons) {
        setDupWarning(err.data)
      } else {
        notify(err.message, 'error')
      }
    } finally {
      setSavingPatient(false)
    }
  }

  const handleSaveVisite = async (e) => {
    e.preventDefault()
    if (!selectedPatient) return
    setSavingVisite(true)
    try {
      const created = await api.post('/visites/', {
        ...visiteForm,
        id_patient: selectedPatient.id_patient,
        id_centre: Number(visiteForm.id_centre),
      })
      notify(
        `Visite #${created.numero_ordre} enregistrée — orientée vers ${created.service_orientation}.`,
      )
      setVisiteModalOpen(false)
      setSearchTerm('')
      loadVisites()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSavingVisite(false)
    }
  }

  const nbEnAttente = visites.filter((v) => v.statut_visite === 'EN_ATTENTE').length
  const nbEnCours = visites.filter((v) =>
    ['EN_CONSULTATION', 'EN_EXAMEN', 'EN_PHARMACIE', 'EN_CAISSE'].includes(v.statut_visite),
  ).length
  const nbCloturees = visites.filter((v) => v.statut_visite === 'CLOTUREE').length

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        eyebrow="Module 1 · Accueil & Aide-soignant"
        title="Enregistrement & File des arrivées"
        description="Recherchez toujours un patient avant de créer un nouveau dossier afin d'éviter tout doublon. L'identité saisie est réutilisée automatiquement dans tous les services."
        actions={
          <button
            type="button"
            onClick={() => {
              setPatientForm({ ...EMPTY_PATIENT, nom: searchTerm.toUpperCase() })
              setDupWarning(null)
              setPatientModalOpen(true)
            }}
            className="btn-primary"
          >
            <UserPlus className="h-4 w-4" />
            Nouveau dossier patient
          </button>
        }
      />

      {/* Rappels métier explicites : constantes papier + secret médical */}
      <div className="grid gap-3 md:grid-cols-2">
        <CloisonnementBanner
          tone="amber"
          title="Constantes sur carnet papier uniquement :"
          message="Température, poids et tension artérielle ne sont jamais saisis dans cette application."
        />
        <CloisonnementBanner
          tone="teal"
          title="Secret médical respecté :"
          message="L'accueil voit uniquement l'identité administrative, le motif et le statut d'orientation (aucun diagnostic)."
        />
      </div>

      {/* KPIs rapides */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Visites affichées" value={visites.length} icon={ClipboardList} accent="pine" />
        <StatCard label="En attente praticien" value={nbEnAttente} icon={Users} accent="amber" />
        <StatCard label="En cours de parcours" value={nbEnCours} icon={UserCheck} accent="sky" />
        <StatCard label="Visites clôturées" value={nbCloturees} icon={FileText} accent="emerald" />
      </div>

      {/* Barre de recherche anti-doublon instantanée */}
      <section className="medical-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#122624]">Recherche anti-doublon instantanée</h2>
            <p className="text-xs text-[#556C69]">
              Tapez un nom, prénom, matricule étudiant, téléphone, école ou profession avant toute création.
            </p>
          </div>
          {searching && <span className="text-xs font-medium text-[#0D5C54]">Recherche...</span>}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#7B8F8C]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Ex. KOUADIO, 24INP-00412, 07 48 12, ESI, Enseignant..."
            className="medical-input pl-10 text-sm"
          />
        </div>

        {hasSearched && (
          <div className="mt-4">
            {searchResults.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#CCD5D1] bg-[#FAFBFB] px-4 py-3.5 text-sm">
                <span className="text-[#556C69]">
                  Aucun dossier existant ne correspond à <strong>« {searchTerm} »</strong>. Vous pouvez créer un nouveau dossier.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPatientForm({ ...EMPTY_PATIENT, nom: searchTerm.trim().toUpperCase() })
                    setDupWarning(null)
                    setPatientModalOpen(true)
                  }}
                  className="btn-primary text-xs"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Créer ce dossier
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#0D5C54]">
                  {searchResults.length} dossier{searchResults.length > 1 ? 's' : ''} trouvé{searchResults.length > 1 ? 's' : ''} — réutilisez la fiche existante :
                </p>
                <div className="divide-y divide-[#E2E8E5] overflow-hidden rounded-xl border border-[#E2E8E5]">
                  {searchResults.map((p) => (
                    <div
                      key={p.id_patient}
                      className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 transition-colors hover:bg-[#FAFBFB]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0D5C54]">{p.code_dossier}</span>
                          <span className="text-sm font-bold text-[#122624]">
                            {p.nom} {p.prenoms}
                          </span>
                          <span className="rounded bg-[#F6F8F7] px-1.5 py-0.5 text-xs text-[#556C69]">
                            {p.age} ans ({p.tranche_age}) · {p.sexe}
                          </span>
                          <ProtectionBadge mode={p.protection_sociale} />
                        </div>
                        <p className="mt-0.5 text-xs text-[#556C69]">
                          {p.categorie_patient}
                          {p.matricule_ou_carte_etudiant ? ` · Matricule ${p.matricule_ou_carte_etudiant}` : ''}
                          {p.ecole_departement_classe ? ` · ${p.ecole_departement_classe}` : ''}
                          {p.contacts ? ` · ${p.contacts}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewVisiteFor(p)}
                        className="btn-primary text-xs"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Nouvelle visite
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* File des arrivées */}
      <section className="medical-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E5] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#122624]">File des arrivées &amp; suivi du parcours</h2>
            <p className="text-xs text-[#556C69]">
              Visualisez en temps réel l&apos;avancement de chaque patient (Accueil → Consultation → Labo → Pharmacie → Caisse).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={centreFilter}
              onChange={(e) => setCentreFilter(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs"
            >
              <option value="all">Tous les centres</option>
              {(referentiels?.centres || []).map((c) => (
                <option key={c.id_centre} value={String(c.id_centre)}>
                  {c.nom_centre}
                </option>
              ))}
            </select>
            <select
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs"
            >
              <option value="TOUS">Tous les statuts</option>
              <option value="EN_ATTENTE">En attente</option>
              <option value="EN_EXAMEN">En examen labo</option>
              <option value="EN_PHARMACIE">En pharmacie</option>
              <option value="EN_CAISSE">En caisse</option>
              <option value="CLOTUREE">Clôturées</option>
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingState />
        ) : visites.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ClipboardList}
              title="Aucune visite trouvée"
              description="Enregistrez une nouvelle arrivée après vérification anti-doublon pour démarrer le parcours patient."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold tracking-wide text-[#556C69] uppercase">
                <tr>
                  <th className="px-4 py-3">N°</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Orientation &amp; Motif</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3">Parcours</th>
                  <th className="px-4 py-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5]">
                {visites.map((v) => (
                  <tr key={v.id_visite} className="transition-colors hover:bg-[#FAFBFB]">
                    <td className="px-4 py-3 align-top">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-[#EEF7F5] px-2 font-mono text-xs font-bold text-[#0B3D37]">
                        #{v.numero_ordre}
                      </span>
                      <p className="mt-1 font-mono text-[11px] text-[#7B8F8C]">
                        {formatTime(v.date_heure_arrivee)}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-bold text-[#122624]">
                        {v.patient?.nom} {v.patient?.prenoms}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#556C69]">
                        <span className="font-mono text-[11px] text-[#0D5C54]">{v.patient?.code_dossier}</span>
                        <span>· {v.patient?.age} ans ({v.patient?.tranche_age})</span>
                        <ProtectionBadge mode={v.patient?.protection_sociale} />
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="text-xs font-bold text-[#0B3D37]">{v.service_orientation}</p>
                      <p className="mt-0.5 text-xs text-[#556C69]">{v.motif}</p>
                      <span className="mt-1 inline-block rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                        {v.type_visite} · {v.mode_entree}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <SiteBadge nomCentre={v.nom_centre} />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <JourneyStepper statut={v.statut_visite} compact />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StatusBadge statut={v.statut_visite} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modale Création Patient (STRICTEMENT sans champs de constantes physiques) */}
      <Modal
        open={patientModalOpen}
        onClose={() => setPatientModalOpen(false)}
        title="Nouveau dossier patient unique"
        subtitle="Identifiant interne `id_patient` généré automatiquement. Aucune constante physique (température, poids, tension) n'est demandée ici."
        maxWidth="max-w-3xl"
      >
        <form id="patient-form" onSubmit={(e) => handleSavePatient(e, false)} className="space-y-5">
          {dupWarning && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="flex-1 space-y-2">
                  <p className="font-bold">Détection anti-doublon !</p>
                  <p className="text-xs">{dupWarning.detail}</p>
                  <div className="space-y-1.5">
                    {dupWarning.doublons.map((d) => (
                      <div
                        key={d.id_patient}
                        className="flex items-center justify-between rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs"
                      >
                        <span>
                          <strong className="font-mono">{d.code_dossier}</strong> — {d.nom} {d.prenoms} ({d.age} ans, {d.matricule_ou_carte_etudiant || 'sans matricule'})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPatientModalOpen(false)
                            openNewVisiteFor(d)
                          }}
                          className="font-semibold text-[#0D5C54] hover:underline"
                        >
                          Utiliser ce dossier
                        </button>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSavePatient(null, true)}
                    className="btn-secondary mt-1 text-xs"
                  >
                    Confirmer la création malgré tout
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 rounded-xl bg-[#FBF1DF] px-3.5 py-2.5 text-xs font-medium text-[#8C5B12]">
            <NotebookPen className="h-4 w-4 shrink-0" />
            Les constantes physiques prises à l&apos;accueil restent inscrites sur le carnet physique du patient.
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Nom *</label>
              <input
                required
                value={patientForm.nom}
                onChange={(e) => setPatientForm({ ...patientForm, nom: e.target.value })}
                className="medical-input"
                placeholder="Ex. KOUASSI"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Prénoms *</label>
              <input
                required
                value={patientForm.prenoms}
                onChange={(e) => setPatientForm({ ...patientForm, prenoms: e.target.value })}
                className="medical-input"
                placeholder="Ex. Jean-Marc"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Sexe *</label>
              <select
                value={patientForm.sexe}
                onChange={(e) => setPatientForm({ ...patientForm, sexe: e.target.value })}
                className="medical-input"
              >
                <option value="M">Masculin</option>
                <option value="F">Féminin</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Âge (ans) *</label>
              <input
                required
                type="number"
                min={0}
                max={120}
                value={patientForm.age}
                onChange={(e) => setPatientForm({ ...patientForm, age: e.target.value })}
                className="medical-input"
                placeholder="Tranche calculée auto"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Date de naissance</label>
              <input
                type="date"
                value={patientForm.date_naissance}
                onChange={(e) => setPatientForm({ ...patientForm, date_naissance: e.target.value })}
                className="medical-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Catégorie patient *</label>
              <select
                value={patientForm.categorie_patient}
                onChange={(e) => setPatientForm({ ...patientForm, categorie_patient: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.categories_patient || ['Étudiant', 'Personnel', 'Famille du personnel', 'Extérieur']).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Protection sociale *</label>
              <select
                value={patientForm.protection_sociale}
                onChange={(e) => setPatientForm({ ...patientForm, protection_sociale: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.protections_sociales || ['Non Assuré', 'CMU', 'Assurance Privée AP', 'CMU + AP', 'Indigent']).map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Matricule / Carte étudiant</label>
              <input
                value={patientForm.matricule_ou_carte_etudiant}
                onChange={(e) => setPatientForm({ ...patientForm, matricule_ou_carte_etudiant: e.target.value })}
                className="medical-input"
                placeholder="Ex. 24INP-00412"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">École / Département / Classe</label>
              <input
                value={patientForm.ecole_departement_classe}
                onChange={(e) => setPatientForm({ ...patientForm, ecole_departement_classe: e.target.value })}
                className="medical-input"
                placeholder="Ex. ESI - STIC 2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Téléphone</label>
              <input
                value={patientForm.contacts}
                onChange={(e) => setPatientForm({ ...patientForm, contacts: e.target.value })}
                className="medical-input"
                placeholder="Ex. 07 48 12 34 56"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Groupe sanguin / Rhésus</label>
              <select
                value={patientForm.groupe_sanguin_rhesus}
                onChange={(e) => setPatientForm({ ...patientForm, groupe_sanguin_rhesus: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.groupes_sanguins || ['Inconnu', 'O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'AB-']).map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Personne à prévenir (urgence)</label>
              <input
                value={patientForm.personne_urgence_nom_contact}
                onChange={(e) => setPatientForm({ ...patientForm, personne_urgence_nom_contact: e.target.value })}
                className="medical-input"
                placeholder="Nom et téléphone"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Profession</label>
              <input
                value={patientForm.profession}
                onChange={(e) => setPatientForm({ ...patientForm, profession: e.target.value })}
                className="medical-input"
                placeholder="Ex. Étudiant, Enseignant..."
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Résidence actuelle</label>
              <input
                value={patientForm.residence_actuelle}
                onChange={(e) => setPatientForm({ ...patientForm, residence_actuelle: e.target.value })}
                className="medical-input"
                placeholder="Ex. Cité INP-HB Centre"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Statut conjugal</label>
              <select
                value={patientForm.statut_conjugal}
                onChange={(e) => setPatientForm({ ...patientForm, statut_conjugal: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.statuts_conjugaux || ['Célibataire', 'Marié(e)', 'Veuf/Veuve', 'Divorcé(e)']).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E2E8E5] pt-4">
            <button type="button" onClick={() => setPatientModalOpen(false)} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={savingPatient} className="btn-primary">
              {savingPatient ? 'Enregistrement...' : 'Créer le dossier et enregistrer la visite'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modale Nouvelle Visite */}
      <Modal
        open={visiteModalOpen}
        onClose={() => setVisiteModalOpen(false)}
        title="Enregistrer une nouvelle visite"
        subtitle={
          selectedPatient
            ? `${selectedPatient.code_dossier} — ${selectedPatient.nom} ${selectedPatient.prenoms} (${selectedPatient.protection_sociale})`
            : ''
        }
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveVisite} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Centre de santé *</label>
              <select
                value={visiteForm.id_centre}
                onChange={(e) => setVisiteForm({ ...visiteForm, id_centre: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.centres || []).map((c) => (
                  <option key={c.id_centre} value={c.id_centre}>{c.nom_centre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Type de visite *</label>
              <select
                value={visiteForm.type_visite}
                onChange={(e) => setVisiteForm({ ...visiteForm, type_visite: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.types_visite || ['Consultant', 'Contrôle', 'Soins']).map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Mode d&apos;entrée *</label>
              <select
                value={visiteForm.mode_entree}
                onChange={(e) => setVisiteForm({ ...visiteForm, mode_entree: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.modes_entree || ['Venue directe', 'Urgence', 'Référé', 'Rendez-vous']).map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Orientation *</label>
              <select
                value={visiteForm.service_orientation}
                onChange={(e) => setVisiteForm({ ...visiteForm, service_orientation: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.services_orientation || ['Médecine Générale', 'ORL', 'Odontologie / Dentiste', 'Laboratoire', 'Soins Infirmiers']).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          {visiteForm.service_orientation === 'Laboratoire' && (
            <div className="grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-indigo-900">Spécialité labo</label>
                <select
                  value={visiteForm.specialite_labo}
                  onChange={(e) => setVisiteForm({ ...visiteForm, specialite_labo: e.target.value })}
                  className="medical-input"
                >
                  {(referentiels?.specialites_labo || []).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-indigo-900">Examen direct (facultatif)</label>
                <input
                  value={visiteForm.type_examen_direct}
                  onChange={(e) => setVisiteForm({ ...visiteForm, type_examen_direct: e.target.value })}
                  placeholder="Ex. TDR Paludisme"
                  className="medical-input"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Motif de venue *</label>
            <textarea
              required
              rows={2}
              value={visiteForm.motif}
              onChange={(e) => setVisiteForm({ ...visiteForm, motif: e.target.value })}
              placeholder="Ex. Fièvre et céphalées depuis hier soir..."
              className="medical-input resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setVisiteModalOpen(false)} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={savingVisite} className="btn-primary">
              {savingVisite ? 'Enregistrement...' : 'Valider l\'arrivée'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
