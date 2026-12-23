import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Clock, FlaskConical, Printer, Search } from 'lucide-react'
import { api } from '../lib/api'
import { formatDateTime } from '../lib/format'
import {
  CloisonnementBanner,
  EmptyState,
  LoadingState,
  Modal,
  PageHeader,
  SiteBadge,
  StatCard,
} from '../components/ui'

export function LaboratoireView({ referentiels, notify, onPrint }) {
  const [examens, setExamens] = useState([])
  const [loading, setLoading] = useState(true)
  const [statutFilter, setStatutFilter] = useState('tous')
  const [specFilter, setSpecFilter] = useState('TOUS')
  const [centreFilter, setCentreFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [activeExam, setActiveExam] = useState(null)
  const [form, setForm] = useState({
    resultat: '',
    cotation_b: 15,
    patient_exterieur: false,
    milda: false,
    cdip_propose: false,
    cdip_realise: false,
    code_depistage_client: '',
    piece_jointe_url: '',
  })
  const [saving, setSaving] = useState(false)

  const loadExamens = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (centreFilter) params.set('centre', centreFilter)
      if (statutFilter !== 'tous') params.set('statut', statutFilter)
      if (specFilter !== 'TOUS') params.set('specialite', specFilter)
      if (search.trim()) params.set('q', search.trim())
      const data = await api.get(`/laboratoire/examens/?${params.toString()}`)
      setExamens(data)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [centreFilter, statutFilter, specFilter, search, notify])

  useEffect(() => {
    loadExamens()
  }, [loadExamens])

  const openValidate = (ex) => {
    setActiveExam(ex)
    setForm({
      resultat: ex.resultat || '',
      cotation_b: ex.cotation_b ?? 15,
      patient_exterieur: Boolean(ex.patient_exterieur),
      milda: Boolean(ex.milda),
      cdip_propose: Boolean(ex.cdip_propose),
      cdip_realise: Boolean(ex.cdip_realise),
      code_depistage_client: ex.code_depistage_client || '',
      piece_jointe_url: ex.piece_jointe_url || '',
    })
  }

  const handleValidate = async (e) => {
    e.preventDefault()
    if (!activeExam) return
    setSaving(true)
    try {
      await api.patch(`/laboratoire/examens/${activeExam.id_examen}/`, {
        ...form,
        cotation_b: Number(form.cotation_b || 0),
      })
      notify(`Résultat validé pour ${activeExam.type_examen} (B=${form.cotation_b}).`)
      setActiveExam(null)
      loadExamens()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const printSingleExam = (ex) => {
    onPrint('RESULTATS_EXAMENS', {
      patient: ex.patient,
      visite: { id_visite: ex.id_visite, numero_ordre: ex.numero_ordre, nom_centre: ex.nom_centre },
      examens: [ex],
    })
  }

  const nbPending = examens.filter((e) => !e.id_utilisateur_labo).length
  const nbMilda = examens.filter((e) => e.milda).length
  const nbCdip = examens.filter((e) => e.cdip_realise).length
  const totalB = examens.reduce((sum, e) => sum + Number(e.cotation_b || 0), 0)

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        eyebrow="Module 3 · Laboratoire"
        title="Analyses, cotation B, MILDA & CDIP/VIH"
        description="Validez les examens en attente sur les 7 spécialités réglementaires et imprimez sélectivement les bulletins de résultats."
      />

      <CloisonnementBanner
        tone="teal"
        title="Cloisonnement laboratoire :"
        message="Accès strict aux demandes d'examens et à l'identité patient. Les diagnostics cliniques et ordonnances restent masqués."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="En attente validation" value={nbPending} icon={Clock} accent="amber" />
        <StatCard label="Total cotation B" value={`B ${totalB}`} hint="Pour Tableau 42" icon={FlaskConical} accent="indigo" />
        <StatCard label="Moustiquaires MILDA" value={nbMilda} hint="Suivi Tableau 43" icon={CheckCircle2} accent="emerald" />
        <StatCard label="Dépistages CDIP réalisés" value={nbCdip} hint="Suivi Tableau 44" icon={CheckCircle2} accent="gold" />
      </div>

      <section className="medical-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E5] p-4">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B8F8C]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher patient, examen, code CDIP..."
              className="medical-input py-1.5 pl-9 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs"
            >
              <option value="tous">Tous statuts</option>
              <option value="en_attente">En attente</option>
              <option value="valide">Validés</option>
            </select>
            <select
              value={specFilter}
              onChange={(e) => setSpecFilter(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs"
            >
              <option value="TOUS">7 spécialités labo</option>
              {(referentiels?.specialites_labo || []).map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={centreFilter}
              onChange={(e) => setCentreFilter(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs"
            >
              <option value="all">Centre &amp; Nord</option>
              {(referentiels?.centres || []).map((c) => (
                <option key={c.id_centre} value={String(c.id_centre)}>{c.nom_centre}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingState />
        ) : examens.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={FlaskConical} title="Aucun examen trouvé" description="Ajustez vos filtres ou attendez une demande du corps médical." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold tracking-wide text-[#556C69] uppercase">
                <tr>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Spécialité &amp; Examen</th>
                  <th className="px-4 py-3">Résultat &amp; Flags</th>
                  <th className="px-4 py-3 text-center">Cotation</th>
                  <th className="px-4 py-3">Site</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5]">
                {examens.map((ex) => {
                  const isDone = Boolean(ex.id_utilisateur_labo)
                  return (
                    <tr key={ex.id_examen} className="hover:bg-[#FAFBFB]">
                      <td className="px-4 py-3 align-top">
                        <p className="font-bold text-[#122624]">
                          {ex.patient?.nom} {ex.patient?.prenoms}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#556C69]">
                          <span className="font-mono text-[#0D5C54]">#{ex.numero_ordre}</span>
                          <span>· {ex.patient?.age} ans</span>
                          {ex.patient_exterieur && (
                            <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              Extérieur
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <p className="text-xs font-semibold text-indigo-700">{ex.specialite_labo}</p>
                        <p className="font-bold text-[#122624]">{ex.type_examen}</p>
                        <p className="text-[11px] text-[#7B8F8C]">
                          {isDone ? `Validé le ${formatDateTime(ex.date_examen)}` : 'En attente de validation'}
                        </p>
                      </td>
                      <td className="px-4 py-3 align-top">
                        {isDone ? (
                          <p className="text-xs font-semibold text-[#122624]">{ex.resultat}</p>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                            <Clock className="h-3 w-3" /> À saisir
                          </span>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {ex.milda && (
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                              MILDA
                            </span>
                          )}
                          {ex.cdip_propose && (
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                              CDIP proposé
                            </span>
                          )}
                          {ex.cdip_realise && (
                            <span className="rounded bg-[#FBF1DF] px-1.5 py-0.5 text-[10px] font-bold text-[#8C5B12]">
                              CDIP réalisé {ex.code_depistage_client ? `(${ex.code_depistage_client})` : ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center align-top">
                        <span className="rounded-md bg-indigo-50 px-2 py-1 font-mono text-xs font-bold text-indigo-800">
                          B {ex.cotation_b}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <SiteBadge nomCentre={ex.nom_centre} />
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openValidate(ex)}
                            className="btn-primary py-1.5 text-xs"
                          >
                            {isDone ? 'Modifier' : 'Saisir résultat'}
                          </button>
                          <button
                            type="button"
                            onClick={() => printSingleExam(ex)}
                            className="btn-secondary p-1.5"
                            title="Imprimer les résultats"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(activeExam)}
        onClose={() => setActiveExam(null)}
        title={`Validation — ${activeExam?.type_examen || ''}`}
        subtitle={
          activeExam
            ? `${activeExam.specialite_labo} · ${activeExam.patient?.nom} ${activeExam.patient?.prenoms}`
            : ''
        }
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleValidate} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Résultat biologique *</label>
            <textarea
              required
              rows={3}
              value={form.resultat}
              onChange={(e) => setForm({ ...form, resultat: e.target.value })}
              placeholder="Ex. Positif (P. falciparum), Négatif, 1.02 g/L..."
              className="medical-input resize-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Cotation B</label>
              <input
                type="number"
                min={0}
                value={form.cotation_b}
                onChange={(e) => setForm({ ...form, cotation_b: e.target.value })}
                className="medical-input font-mono"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Code dépistage client (CDIP)</label>
              <input
                value={form.code_depistage_client}
                onChange={(e) => setForm({ ...form, code_depistage_client: e.target.value })}
                placeholder="Ex. CDIP-2026-041"
                className="medical-input font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#FAFBFB] p-3.5 text-xs">
            <label className="flex items-center gap-2 font-medium text-[#2C4340]">
              <input
                type="checkbox"
                checked={form.patient_exterieur}
                onChange={(e) => setForm({ ...form, patient_exterieur: e.target.checked })}
              />
              Patient extérieur INP-HB
            </label>
            <label className="flex items-center gap-2 font-medium text-[#2C4340]">
              <input
                type="checkbox"
                checked={form.milda}
                onChange={(e) => setForm({ ...form, milda: e.target.checked })}
              />
              Moustiquaire MILDA remise
            </label>
            <label className="flex items-center gap-2 font-medium text-[#2C4340]">
              <input
                type="checkbox"
                checked={form.cdip_propose}
                onChange={(e) => setForm({ ...form, cdip_propose: e.target.checked })}
              />
              CDIP / VIH proposé
            </label>
            <label className="flex items-center gap-2 font-medium text-[#2C4340]">
              <input
                type="checkbox"
                checked={form.cdip_realise}
                onChange={(e) => setForm({ ...form, cdip_realise: e.target.checked })}
              />
              CDIP / VIH réalisé
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Lien pièce jointe (facultatif)</label>
            <input
              value={form.piece_jointe_url}
              onChange={(e) => setForm({ ...form, piece_jointe_url: e.target.value })}
              placeholder="https://..."
              className="medical-input"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setActiveExam(null)} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Validation...' : 'Valider le résultat'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
