import { useCallback, useEffect, useState } from 'react'
import { Banknote, CheckCircle2, CreditCard, Lock, Printer, Receipt, Search, Wallet } from 'lucide-react'
import { api } from '../lib/api'
import { formatDateTime, formatFCFA } from '../lib/format'
import {
  CloisonnementBanner,
  EmptyState,
  LoadingState,
  Modal,
  PageHeader,
  ProtectionBadge,
  SiteBadge,
  StatCard,
  StatusBadge,
} from '../components/ui'

export function CaisseView({ referentiels, notify, onPrint }) {
  const [visites, setVisites] = useState([])
  const [recettes, setRecettes] = useState(null)
  const [loading, setLoading] = useState(true)
  const [centreFilter, setCentreFilter] = useState('all')
  const [statutFilter, setStatutFilter] = useState('TOUS')
  const [search, setSearch] = useState('')

  const [billingVisite, setBillingVisite] = useState(null)
  const [form, setForm] = useState({
    nature_prestation: 'Consultations',
    mode_prise_en_charge: 'Non Assuré',
    cout_unitaire: 1000,
    part_structure: 0,
    montant_recu: 1000,
    cloturer_visite: true,
  })
  const [saving, setSaving] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (centreFilter) params.set('centre', centreFilter)
      if (statutFilter !== 'TOUS') params.set('statut', statutFilter)
      if (search.trim()) params.set('q', search.trim())
      const [vData, rData] = await Promise.all([
        api.get(`/caisse/visites/?${params.toString()}`),
        api.get(`/caisse/recettes-jour/?centre=${centreFilter}`),
      ])
      setVisites(vData)
      setRecettes(rData)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [centreFilter, statutFilter, search, notify])

  useEffect(() => {
    loadData()
  }, [loadData])

  const recalcAmounts = (nature, mode, customCout) => {
    const tarifs = referentiels?.tarifs_prestations || {}
    const tauxMap = referentiels?.taux_prise_en_charge || {}
    const cout = Number(customCout ?? tarifs[nature] ?? 1000)
    const taux = Number(tauxMap[mode] ?? 0)
    const partStructure = Math.round(cout * taux)
    const montantRecu = Math.max(0, cout - partStructure)
    return { cout_unitaire: cout, part_structure: partStructure, montant_recu: montantRecu }
  }

  const openBilling = (visite) => {
    const defaultNature =
      visite.service_orientation === 'Odontologie / Dentiste'
        ? 'Odontologie'
        : visite.service_orientation === 'Laboratoire'
          ? 'Laboratoire'
          : 'Consultations'
    const mode = visite.patient?.protection_sociale || 'Non Assuré'
    const amounts = recalcAmounts(defaultNature, mode)
    setBillingVisite(visite)
    setForm({
      nature_prestation: defaultNature,
      mode_prise_en_charge: mode,
      ...amounts,
      cloturer_visite: true,
    })
  }

  const handleSavePayment = async (e) => {
    e.preventDefault()
    if (!billingVisite) return
    setSaving(true)
    try {
      const created = await api.post('/caisse/prestations/', {
        id_visite: billingVisite.id_visite,
        nature_prestation: form.nature_prestation,
        mode_prise_en_charge: form.mode_prise_en_charge,
        cout_unitaire: Number(form.cout_unitaire),
        part_structure: Number(form.part_structure),
        montant_recu: Number(form.montant_recu),
        cloturer_visite: form.cloturer_visite,
      })
      notify(
        `Encaissement enregistré (${formatFCFA(created.montant_recu)} reçu · ${formatFCFA(created.part_structure)} part structure).`,
      )
      setBillingVisite(null)
      loadData()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const printReceipt = (visite) => {
    onPrint('RECU_CAISSE', {
      patient: visite.patient,
      visite: {
        id_visite: visite.id_visite,
        numero_ordre: visite.numero_ordre,
        nom_centre: visite.nom_centre,
      },
      prestations: visite.prestations || [],
    })
  }

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        eyebrow="Module 5 · Caisse & Agent administratif"
        title="Facturation, prise en charge & recettes"
        description="Encaissez les prestations selon la couverture sociale du patient et suivez la part structure à recouvrer."
      />

      {/* Strict medical secrecy notice */}
      <CloisonnementBanner
        tone="amber"
        title="Secret médical strictement garanti :"
        message="Cet écran est cloisonné côté serveur. Aucun motif médical, diagnostic, résultat d'examen ni prescription n'est visible par la Caisse."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Recettes du jour"
          value={formatFCFA(recettes?.jour?.total_recu || 0)}
          hint={`${recettes?.jour?.nb_actes || 0} acte(s) encaissé(s)`}
          icon={Banknote}
          accent="emerald"
        />
        <StatCard
          label="Cumul encaissé"
          value={formatFCFA(recettes?.cumul?.total_recu || 0)}
          hint="Part patient perçue"
          icon={Wallet}
          accent="pine"
        />
        <StatCard
          label="Part structure à recouvrer"
          value={formatFCFA(recettes?.cumul?.total_part_structure || 0)}
          hint="CMU, Assurance Privée AP, Indigent"
          icon={CreditCard}
          accent="gold"
        />
        <StatCard
          label="Total facturé"
          value={formatFCFA(recettes?.cumul?.total_facture || 0)}
          hint={`${recettes?.cumul?.nb_actes || 0} prestation(s)`}
          icon={Receipt}
          accent="sky"
        />
      </div>

      {/* Visits billing table */}
      <section className="medical-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E5] p-4">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B8F8C]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher patient ou matricule..."
              className="medical-input py-1.5 pl-9 text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs"
            >
              <option value="TOUS">Tous les dossiers</option>
              <option value="EN_CAISSE">À encaisser (En caisse)</option>
              <option value="CLOTUREE">Clôturées / Payées</option>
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
        ) : visites.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={Receipt} title="Aucune visite à facturer" description="Les visites prêtes pour encaissement s'afficheront ici." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold tracking-wide text-[#556C69] uppercase">
                <tr>
                  <th className="px-4 py-3">N° &amp; Date</th>
                  <th className="px-4 py-3">Patient (administratif)</th>
                  <th className="px-4 py-3">Couverture</th>
                  <th className="px-4 py-3">Service / Site</th>
                  <th className="px-4 py-3 text-right">Facturé / Reçu / Structure</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8E5]">
                {visites.map((v) => (
                  <tr key={v.id_visite} className="hover:bg-[#FAFBFB]">
                    <td className="px-4 py-3 align-top">
                      <span className="font-mono text-xs font-bold text-[#0D5C54]">#{v.numero_ordre}</span>
                      <p className="text-[11px] text-[#7B8F8C]">{formatDateTime(v.date_heure_arrivee)}</p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="font-bold text-[#122624]">
                        {v.patient?.nom} {v.patient?.prenoms}
                      </p>
                      <p className="text-xs text-[#556C69]">
                        {v.patient?.code_dossier} · {v.patient?.categorie_patient}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-amber-800">
                        <Lock className="h-2.5 w-2.5" /> Données médicales masquées
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <ProtectionBadge mode={v.patient?.protection_sociale} />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <p className="text-xs font-semibold text-[#2C4340]">{v.service_orientation}</p>
                      <div className="mt-1">
                        <SiteBadge nomCentre={v.nom_centre} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right align-top font-mono text-xs">
                      <p className="font-bold text-[#122624]">{formatFCFA(v.total_facture)}</p>
                      <p className="text-emerald-700">Reçu : {formatFCFA(v.total_recu)}</p>
                      <p className="text-[#A36F1E]">Struct. : {formatFCFA(v.total_part_structure)}</p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StatusBadge statut={v.statut_visite} />
                    </td>
                    <td className="px-4 py-3 text-right align-top">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openBilling(v)}
                          className="btn-primary py-1.5 text-xs"
                        >
                          {v.prestations?.length ? 'Ajouter acte' : 'Encaisser'}
                        </button>
                        {v.prestations?.length > 0 && (
                          <button
                            type="button"
                            onClick={() => printReceipt(v)}
                            className="btn-secondary p-1.5"
                            title="Imprimer reçu de caisse"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Billing Modal */}
      <Modal
        open={Boolean(billingVisite)}
        onClose={() => setBillingVisite(null)}
        title="Facturation & encaissement"
        subtitle={
          billingVisite
            ? `Visite #${billingVisite.numero_ordre} — ${billingVisite.patient?.nom} ${billingVisite.patient?.prenoms}`
            : ''
        }
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSavePayment} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Nature de la prestation *</label>
              <select
                value={form.nature_prestation}
                onChange={(e) => {
                  const nature = e.target.value
                  const amounts = recalcAmounts(nature, form.mode_prise_en_charge)
                  setForm({ ...form, nature_prestation: nature, ...amounts })
                }}
                className="medical-input"
              >
                {(referentiels?.natures_prestation || []).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Mode de prise en charge *</label>
              <select
                value={form.mode_prise_en_charge}
                onChange={(e) => {
                  const mode = e.target.value
                  const amounts = recalcAmounts(form.nature_prestation, mode, form.cout_unitaire)
                  setForm({ ...form, mode_prise_en_charge: mode, ...amounts })
                }}
                className="medical-input"
              >
                {(referentiels?.protections_sociales || []).map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 rounded-xl border border-[#C5E0DA] bg-[#EEF7F5]/60 p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#0B3D37] uppercase">Coût unitaire</label>
              <input
                type="number"
                min={0}
                value={form.cout_unitaire}
                onChange={(e) => {
                  const amounts = recalcAmounts(form.nature_prestation, form.mode_prise_en_charge, e.target.value)
                  setForm({ ...form, ...amounts })
                }}
                className="medical-input font-mono text-sm font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-[#A36F1E] uppercase">Part structure</label>
              <input
                type="number"
                min={0}
                value={form.part_structure}
                onChange={(e) =>
                  setForm({
                    ...form,
                    part_structure: Number(e.target.value),
                    montant_recu: Math.max(0, Number(form.cout_unitaire) - Number(e.target.value)),
                  })
                }
                className="medical-input font-mono text-sm font-bold"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-emerald-800 uppercase">Montant reçu</label>
              <input
                type="number"
                min={0}
                value={form.montant_recu}
                onChange={(e) => setForm({ ...form, montant_recu: Number(e.target.value) })}
                className="medical-input font-mono text-sm font-bold text-emerald-900"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-[#2C4340]">
            <input
              type="checkbox"
              checked={form.cloturer_visite}
              onChange={(e) => setForm({ ...form, cloturer_visite: e.target.checked })}
            />
            Clôturer automatiquement le parcours patient après encaissement
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBillingVisite(null)} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Validation...' : 'Valider l\'encaissement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
