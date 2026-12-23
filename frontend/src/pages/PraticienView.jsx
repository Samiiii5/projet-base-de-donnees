import { useCallback, useEffect, useState } from 'react'
import {
  FileText,
  FlaskConical,
  History,
  Pill,
  Plus,
  Printer,
  Save,
  Stethoscope,
  Trash2,
} from 'lucide-react'
import { api } from '../lib/api'
import { formatDateTime } from '../lib/format'
import {
  EmptyState,
  JourneyStepper,
  LoadingState,
  PageHeader,
  ProtectionBadge,
  SiteBadge,
  StatusBadge,
} from '../components/ui'

export function PraticienView({ user, referentiels, notify, onPrint }) {
  const [queue, setQueue] = useState([])
  const [medicaments, setMedicaments] = useState([])
  const [loading, setLoading] = useState(true)
  const [serviceFilter, setServiceFilter] = useState('TOUS')
  const [centreFilter, setCentreFilter] = useState('all')

  const [selectedVisite, setSelectedVisite] = useState(null)
  const [historique, setHistorique] = useState(null)
  const [loadingHist, setLoadingHist] = useState(false)

  const [form, setForm] = useState({
    antecedents_medicaux: '',
    antecedents_chirurgicaux_gyneco: '',
    modes_de_vie: '',
    recherche_tuberculose: 'Non suspect',
    examen_physique: '',
    diagnostic_retenu: '',
    autres_pathologies: '',
    conseils_hygieno_dietetiques: '',
  })
  const [prescriptions, setPrescriptions] = useState([])
  const [examensDemandes, setExamensDemandes] = useState([])
  const [saving, setSaving] = useState(false)
  const [savedConsultation, setSavedConsultation] = useState(null)

  const loadQueue = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (centreFilter) params.set('centre', centreFilter)
      if (serviceFilter !== 'TOUS') params.set('service', serviceFilter)
      const [qData, mData] = await Promise.all([
        api.get(`/praticien/file-attente/?${params.toString()}`),
        api.get('/medicaments/'),
      ])
      setQueue(qData)
      setMedicaments(mData)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [centreFilter, serviceFilter, notify])

  useEffect(() => {
    loadQueue()
  }, [loadQueue])

  const openPatientChart = async (visite) => {
    setSelectedVisite(visite)
    setLoadingHist(true)
    setPrescriptions([])
    setExamensDemandes([])
    setSavedConsultation(null)
    try {
      const hist = await api.get(`/patients/${visite.id_patient}/historique-medical/`)
      setHistorique(hist)
      const currentEntry = hist.visites.find((v) => v.id_visite === visite.id_visite)
      if (currentEntry?.consultation) {
        const c = currentEntry.consultation
        setSavedConsultation(c)
        setForm({
          antecedents_medicaux: c.antecedents_medicaux || '',
          antecedents_chirurgicaux_gyneco: c.antecedents_chirurgicaux_gyneco || '',
          modes_de_vie: c.modes_de_vie || '',
          recherche_tuberculose: c.recherche_tuberculose || 'Non suspect',
          examen_physique: c.examen_physique || '',
          diagnostic_retenu: c.diagnostic_retenu || '',
          autres_pathologies: c.autres_pathologies || '',
          conseils_hygieno_dietetiques: c.conseils_hygieno_dietetiques || '',
        })
        setPrescriptions(
          (c.prescriptions || []).map((rx) => ({
            id_medicament: rx.id_medicament,
            posologie: rx.posologie,
            voie_administration: rx.voie_administration,
            duree: rx.duree,
            quantite_prescrite: rx.quantite_prescrite,
          })),
        )
      } else {
        setForm({
          antecedents_medicaux: '',
          antecedents_chirurgicaux_gyneco: '',
          modes_de_vie: '',
          recherche_tuberculose: 'Non suspect',
          examen_physique: '',
          diagnostic_retenu: '',
          autres_pathologies: '',
          conseils_hygieno_dietetiques: '',
        })
      }
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoadingHist(false)
    }
  }

  const addPrescriptionLine = () => {
    const firstMed = medicaments[0]?.id_medicament || ''
    setPrescriptions([
      ...prescriptions,
      {
        id_medicament: firstMed,
        posologie: '1 comprimé matin et soir',
        voie_administration: 'Orale',
        duree: '5 jours',
        quantite_prescrite: 10,
      },
    ])
  }

  const addExamenLine = () => {
    setExamensDemandes([
      ...examensDemandes,
      {
        specialite_labo: 'Parasitologie',
        type_examen: 'TDR Paludisme',
        cotation_b: 15,
        milda: false,
        cdip_propose: false,
      },
    ])
  }

  const handleSaveConsultation = async (e) => {
    e.preventDefault()
    if (!selectedVisite) return
    setSaving(true)
    try {
      const res = await api.post('/consultations/', {
        id_visite: selectedVisite.id_visite,
        ...form,
        prescriptions: prescriptions.filter((p) => p.id_medicament),
        examens_demandes: examensDemandes.filter((ex) => ex.type_examen.trim()),
      })
      setSavedConsultation(res.consultation)
      setExamensDemandes([])
      notify(`Consultation enregistrée. Nouveau statut : ${res.statut_visite}.`)
      setSelectedVisite({ ...selectedVisite, statut_visite: res.statut_visite })
      const hist = await api.get(`/patients/${selectedVisite.id_patient}/historique-medical/`)
      setHistorique(hist)
      loadQueue()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const triggerPrint = (typeDoc) => {
    if (!selectedVisite) return
    const currentEntry = historique?.visites?.find((v) => v.id_visite === selectedVisite.id_visite)
    onPrint(typeDoc, {
      patient: historique?.patient || selectedVisite.patient,
      visite: selectedVisite,
      consultation: savedConsultation || currentEntry?.consultation,
      examens: currentEntry?.examens || [],
      praticien: user.nom_complet,
    })
  }

  return (
    <div className="space-y-5 animate-enter">
      <PageHeader
        eyebrow="Module 2 · Corps médical (Médecin, ORL, Dentiste)"
        title="Consultations & Conduite à tenir"
        description="Ouvrez une fiche patient pré-remplie, consultez l'historique et les résultats du laboratoire, prescrivez et imprimez sélectivement."
      />

      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left column: queue */}
        <section className="medical-card flex flex-col overflow-hidden xl:col-span-4">
          <div className="space-y-2.5 border-b border-[#E2E8E5] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#122624]">File des patients orientés</h2>
              <span className="rounded-full bg-[#EEF7F5] px-2 py-0.5 font-mono text-xs font-bold text-[#0D5C54]">
                {queue.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={centreFilter}
                onChange={(e) => setCentreFilter(e.target.value)}
                className="medical-input py-1.5 text-xs"
              >
                <option value="all">Centre &amp; Nord</option>
                {(referentiels?.centres || []).map((c) => (
                  <option key={c.id_centre} value={String(c.id_centre)}>{c.nom_centre}</option>
                ))}
              </select>
              <select
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value)}
                className="medical-input py-1.5 text-xs"
              >
                <option value="TOUS">Tous services</option>
                {(referentiels?.services_orientation || []).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="max-h-[70vh] divide-y divide-[#E2E8E5] overflow-y-auto">
            {loading ? (
              <LoadingState label="Chargement file..." />
            ) : queue.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={Stethoscope} title="Aucun patient orienté" description="Modifiez le filtre de centre ou de service." />
              </div>
            ) : (
              queue.map((v) => {
                const active = selectedVisite?.id_visite === v.id_visite
                return (
                  <button
                    key={v.id_visite}
                    type="button"
                    onClick={() => openPatientChart(v)}
                    className={`w-full p-3.5 text-left transition-colors ${
                      active
                        ? 'border-l-4 border-[#0D5C54] bg-[#EEF7F5]/75'
                        : 'hover:bg-[#FAFBFB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#122624]">
                        {v.patient?.nom} {v.patient?.prenoms}
                      </p>
                      <span className="font-mono text-xs font-bold text-[#0D5C54]">#{v.numero_ordre}</span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[#2C4340]">{v.service_orientation}</p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-[#556C69]">{v.motif}</p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                      <StatusBadge statut={v.statut_visite} />
                      <span className="text-[11px] text-[#7B8F8C]">{v.nom_centre}</span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </section>

        {/* Right column: active patient chart */}
        <section className="space-y-5 xl:col-span-8">
          {!selectedVisite ? (
            <div className="medical-card p-10">
              <EmptyState
                icon={Stethoscope}
                title="Sélectionnez un patient dans la file"
                description="La fiche unique pré-remplie, son historique médical, les résultats de laboratoire et la Conduite à tenir s'afficheront ici."
              />
            </div>
          ) : loadingHist ? (
            <div className="medical-card p-10">
              <LoadingState label="Ouverture du dossier médical..." />
            </div>
          ) : (
            <>
              {/* Patient Header Card */}
              <div className="medical-card space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0D5C54]">
                        {selectedVisite.patient?.code_dossier}
                      </span>
                      <h2 className="text-xl font-extrabold text-[#122624]">
                        {selectedVisite.patient?.nom} {selectedVisite.patient?.prenoms}
                      </h2>
                      <ProtectionBadge mode={selectedVisite.patient?.protection_sociale} />
                      <SiteBadge nomCentre={selectedVisite.nom_centre} />
                    </div>
                    <p className="mt-1 text-xs text-[#556C69]">
                      {selectedVisite.patient?.age} ans ({selectedVisite.patient?.tranche_age}) · {selectedVisite.patient?.sexe} · {selectedVisite.patient?.categorie_patient}
                      {selectedVisite.patient?.ecole_departement_classe ? ` · ${selectedVisite.patient.ecole_departement_classe}` : ''}
                      {selectedVisite.patient?.groupe_sanguin_rhesus ? ` · Groupe ${selectedVisite.patient.groupe_sanguin_rhesus}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => triggerPrint('FICHE_VISITE')} className="btn-secondary text-xs">
                      <Printer className="h-3.5 w-3.5" />
                      Fiche de visite
                    </button>
                    <button type="button" onClick={() => triggerPrint('ORDONNANCE')} className="btn-secondary text-xs">
                      <Pill className="h-3.5 w-3.5" />
                      Ordonnance
                    </button>
                    <button type="button" onClick={() => triggerPrint('BILLET_ABSENCE')} className="btn-secondary text-xs">
                      <FileText className="h-3.5 w-3.5" />
                      Billet d&apos;absence
                    </button>
                  </div>
                </div>

                <JourneyStepper statut={selectedVisite.statut_visite} />

                <div className="rounded-xl bg-[#FAFBFB] px-4 py-2.5 text-sm">
                  <strong className="text-[#0B3D37]">Motif d&apos;accueil :</strong>{' '}
                  <span className="text-[#2C4340]">{selectedVisite.motif}</span>
                </div>
              </div>

              {/* Consultation Form */}
              <form onSubmit={handleSaveConsultation} className="medical-card space-y-5 p-5">
                <h3 className="text-base font-bold text-[#122624]">Saisie de la consultation</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2C4340]">
                      Antécédents médicaux (HTA, diabète, asthme...)
                    </label>
                    <textarea
                      rows={2}
                      value={form.antecedents_medicaux}
                      onChange={(e) => setForm({ ...form, antecedents_medicaux: e.target.value })}
                      className="medical-input resize-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2C4340]">
                      Antécédents chirurgicaux / gynéco-obstétricaux
                    </label>
                    <textarea
                      rows={2}
                      value={form.antecedents_chirurgicaux_gyneco}
                      onChange={(e) => setForm({ ...form, antecedents_chirurgicaux_gyneco: e.target.value })}
                      className="medical-input resize-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Modes de vie &amp; allergies</label>
                    <input
                      value={form.modes_de_vie}
                      onChange={(e) => setForm({ ...form, modes_de_vie: e.target.value })}
                      className="medical-input"
                      placeholder="Ex. non fumeur, allergie pénicilline..."
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Recherche tuberculose</label>
                    <select
                      value={form.recherche_tuberculose}
                      onChange={(e) => setForm({ ...form, recherche_tuberculose: e.target.value })}
                      className="medical-input"
                    >
                      {(referentiels?.recherche_tuberculose || ['Non suspect', 'Suspect - Toux > 2 semaines', 'Référé CDT', 'Négatif']).map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Examen physique</label>
                  <textarea
                    rows={2}
                    value={form.examen_physique}
                    onChange={(e) => setForm({ ...form, examen_physique: e.target.value })}
                    className="medical-input resize-none"
                    placeholder="Observations cliniques du praticien..."
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#0B3D37]">Diagnostic retenu *</label>
                    <input
                      required
                      value={form.diagnostic_retenu}
                      onChange={(e) => setForm({ ...form, diagnostic_retenu: e.target.value })}
                      className="medical-input font-semibold"
                      placeholder="Ex. Paludisme simple, Otite aiguë..."
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Autres pathologies associées</label>
                    <input
                      value={form.autres_pathologies}
                      onChange={(e) => setForm({ ...form, autres_pathologies: e.target.value })}
                      className="medical-input"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Conseils hygiéno-diététiques</label>
                  <input
                    value={form.conseils_hygieno_dietetiques}
                    onChange={(e) => setForm({ ...form, conseils_hygieno_dietetiques: e.target.value })}
                    className="medical-input"
                    placeholder="Hydratation, repos, mesures préventives..."
                  />
                </div>

                {/* Conduite à tenir — Prescriptions */}
                <div className="space-y-3 rounded-xl border border-[#C5E0DA] bg-[#EEF7F5]/45 p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-[#0B3D37]">
                      <Pill className="h-4 w-4" />
                      Conduite à tenir (Prescriptions transmises à la Pharmacie)
                    </h4>
                    <button type="button" onClick={addPrescriptionLine} className="btn-secondary py-1.5 text-xs">
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter un médicament
                    </button>
                  </div>
                  {prescriptions.length === 0 ? (
                    <p className="text-xs text-[#556C69]">Aucune ligne prescrite pour le moment.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {prescriptions.map((rx, idx) => (
                        <div key={idx} className="grid gap-2 rounded-lg border border-[#E2E8E5] bg-white p-3 sm:grid-cols-12">
                          <select
                            value={rx.id_medicament}
                            onChange={(e) => {
                              const next = [...prescriptions]
                              next[idx].id_medicament = Number(e.target.value)
                              setPrescriptions(next)
                            }}
                            className="medical-input py-1.5 text-xs sm:col-span-4"
                          >
                            {medicaments.map((m) => (
                              <option key={m.id_medicament} value={m.id_medicament}>
                                {m.nom_medicament} ({m.forme_dosage})
                              </option>
                            ))}
                          </select>
                          <input
                            value={rx.posologie}
                            onChange={(e) => {
                              const next = [...prescriptions]
                              next[idx].posologie = e.target.value
                              setPrescriptions(next)
                            }}
                            placeholder="Posologie"
                            className="medical-input py-1.5 text-xs sm:col-span-3"
                          />
                          <select
                            value={rx.voie_administration}
                            onChange={(e) => {
                              const next = [...prescriptions]
                              next[idx].voie_administration = e.target.value
                              setPrescriptions(next)
                            }}
                            className="medical-input py-1.5 text-xs sm:col-span-2"
                          >
                            {(referentiels?.voies_administration || ['Orale', 'IV', 'IM', 'Locale']).map((w) => (
                              <option key={w} value={w}>{w}</option>
                            ))}
                          </select>
                          <input
                            value={rx.duree}
                            onChange={(e) => {
                              const next = [...prescriptions]
                              next[idx].duree = e.target.value
                              setPrescriptions(next)
                            }}
                            placeholder="Durée"
                            className="medical-input py-1.5 text-xs sm:col-span-1"
                          />
                          <input
                            type="number"
                            min={1}
                            value={rx.quantite_prescrite}
                            onChange={(e) => {
                              const next = [...prescriptions]
                              next[idx].quantite_prescrite = Number(e.target.value)
                              setPrescriptions(next)
                            }}
                            className="medical-input py-1.5 text-xs font-mono sm:col-span-1"
                            title="Quantité prescrite"
                          />
                          <button
                            type="button"
                            onClick={() => setPrescriptions(prescriptions.filter((_, i) => i !== idx))}
                            className="flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 sm:col-span-1"
                            aria-label="Retirer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Examens complémentaires demandés au Labo */}
                <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/45 p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-indigo-950">
                      <FlaskConical className="h-4 w-4" />
                      Demander des examens au Laboratoire
                    </h4>
                    <button type="button" onClick={addExamenLine} className="btn-secondary py-1.5 text-xs">
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter un examen
                    </button>
                  </div>
                  {examensDemandes.length === 0 ? (
                    <p className="text-xs text-[#556C69]">Aucun nouvel examen demandé lors de cette sauvegarde.</p>
                  ) : (
                    <div className="space-y-2">
                      {examensDemandes.map((ex, idx) => (
                        <div key={idx} className="grid gap-2 rounded-lg border border-indigo-100 bg-white p-3 sm:grid-cols-12">
                          <select
                            value={ex.specialite_labo}
                            onChange={(e) => {
                              const next = [...examensDemandes]
                              next[idx].specialite_labo = e.target.value
                              setExamensDemandes(next)
                            }}
                            className="medical-input py-1.5 text-xs sm:col-span-4"
                          >
                            {(referentiels?.specialites_labo || []).map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                          <select
                            value={ex.type_examen}
                            onChange={(e) => {
                              const found = (referentiels?.catalogue_examens || []).find((c) => c.type_examen === e.target.value)
                              const next = [...examensDemandes]
                              next[idx].type_examen = e.target.value
                              if (found) {
                                next[idx].specialite_labo = found.specialite_labo
                                next[idx].cotation_b = found.cotation_b
                              }
                              setExamensDemandes(next)
                            }}
                            className="medical-input py-1.5 text-xs sm:col-span-4"
                          >
                            {(referentiels?.catalogue_examens || []).map((c) => (
                              <option key={c.type_examen} value={c.type_examen}>{c.type_examen}</option>
                            ))}
                          </select>
                          <label className="flex items-center gap-1 text-xs sm:col-span-1">
                            <input
                              type="checkbox"
                              checked={ex.milda}
                              onChange={(e) => {
                                const next = [...examensDemandes]
                                next[idx].milda = e.target.checked
                                setExamensDemandes(next)
                              }}
                            />
                            MILDA
                          </label>
                          <label className="flex items-center gap-1 text-xs sm:col-span-2">
                            <input
                              type="checkbox"
                              checked={ex.cdip_propose}
                              onChange={(e) => {
                                const next = [...examensDemandes]
                                next[idx].cdip_propose = e.target.checked
                                setExamensDemandes(next)
                              }}
                            />
                            CDIP prop.
                          </label>
                          <button
                            type="button"
                            onClick={() => setExamensDemandes(examensDemandes.filter((_, i) => i !== idx))}
                            className="flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 sm:col-span-1"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button type="submit" disabled={saving} className="btn-primary">
                    <Save className="h-4 w-4" />
                    {saving ? 'Enregistrement...' : 'Enregistrer la consultation & transmettre'}
                  </button>
                </div>
              </form>

              {/* Chronological History & Lab Results */}
              <div className="medical-card p-5">
                <h3 className="mb-4 flex items-center gap-2 text-base font-bold text-[#122624]">
                  <History className="h-4 w-4 text-[#0D5C54]" />
                  Historique chronologique &amp; résultats de laboratoire ({historique?.visites?.length || 0})
                </h3>
                <div className="space-y-3">
                  {(historique?.visites || []).map((hv) => (
                    <div key={hv.id_visite} className="rounded-xl border border-[#E2E8E5] bg-[#FAFBFB] p-4 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0D5C54]">#{hv.numero_ordre}</span>
                          <span className="font-semibold text-[#122624]">{formatDateTime(hv.date_heure_arrivee)}</span>
                          <span className="text-xs text-[#556C69]">· {hv.nom_centre} · {hv.service_orientation}</span>
                        </div>
                        <StatusBadge statut={hv.statut_visite} />
                      </div>
                      {hv.consultation && (
                        <p className="mt-2 text-xs text-[#2C4340]">
                          <strong>Diagnostic :</strong> {hv.consultation.diagnostic_retenu} ({hv.consultation.praticien})
                        </p>
                      )}
                      {hv.examens?.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {hv.examens.map((ex) => (
                            <span
                              key={ex.id_examen}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs ${
                                ex.resultat
                                  ? 'bg-indigo-50 text-indigo-900 ring-1 ring-inset ring-indigo-200'
                                  : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                              }`}
                            >
                              <FlaskConical className="h-3 w-3" />
                              {ex.type_examen} : <strong>{ex.resultat || 'En attente'}</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
