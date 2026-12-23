import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Clock, PackageCheck, Pill, Plus, Search } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { formatDateTime } from '../lib/format'
import {
  CloisonnementBanner,
  EmptyState,
  LoadingState,
  Modal,
  PageHeader,
  ProtectionBadge,
  StatCard,
} from '../components/ui'

export function PharmacieView({ notify }) {
  const [rows, setRows] = useState([])
  const [topMeds, setTopMeds] = useState([])
  const [loading, setLoading] = useState(true)
  const [statutFilter, setStatutFilter] = useState('tous')
  const [search, setSearch] = useState('')

  const [dispenseItem, setDispenseItem] = useState(null)
  const [qty, setQty] = useState(0)
  const [saving, setSaving] = useState(false)

  const [medModalOpen, setMedModalOpen] = useState(false)
  const [newMed, setNewMed] = useState({ nom_medicament: '', forme_dosage: '' })

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (statutFilter !== 'tous') params.set('statut', statutFilter)
      if (search.trim()) params.set('q', search.trim())
      const [rx, top] = await Promise.all([
        api.get(`/pharmacie/prescriptions/?${params.toString()}`),
        api.get('/pharmacie/top-medicaments/'),
      ])
      setRows(rx)
      setTopMeds(top)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [statutFilter, search, notify])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleDispense = async (e) => {
    e.preventDefault()
    if (!dispenseItem) return
    setSaving(true)
    try {
      await api.patch(`/pharmacie/prescriptions/${dispenseItem.id}/delivrer/`, {
        quantite_delivree: Number(qty),
      })
      notify(`${dispenseItem.nom_medicament} délivré (${qty} unité(s)).`)
      setDispenseItem(null)
      loadData()
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleAddMed = async (e) => {
    e.preventDefault()
    try {
      await api.post('/medicaments/', newMed)
      notify(`Médicament "${newMed.nom_medicament}" ajouté au catalogue.`)
      setNewMed({ nom_medicament: '', forme_dosage: '' })
      setMedModalOpen(false)
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const pending = rows.filter((r) => !r.date_delivrance).length
  const delivered = rows.filter((r) => r.date_delivrance).length

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        eyebrow="Module 4 · Pharmacie"
        title="Conduite à tenir & délivrance"
        description="Recherchez un patient par nom ou identifiant pour afficher uniquement ses médicaments prescrits et valider les quantités délivrées."
        actions={
          <button type="button" onClick={() => setMedModalOpen(true)} className="btn-secondary">
            <Plus className="h-4 w-4" />
            Ajouter un médicament
          </button>
        }
      />

      <CloisonnementBanner
        tone="teal"
        title="Cloisonnement pharmacie :"
        message="Seule la Conduite à tenir (médicament, posologie, voie, durée) est affichée — aucun diagnostic médical n'est transmis."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="À délivrer" value={pending} icon={Clock} accent="amber" />
        <StatCard label="Lignes délivrées" value={delivered} icon={CheckCircle2} accent="emerald" />
        <StatCard label="Références actives" value={topMeds.length} hint="Médicaments tracés" icon={Pill} accent="pine" />
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Table prescriptions */}
        <section className="medical-card overflow-hidden xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E5] p-4">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7B8F8C]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nom, matricule, ID ou médicament..."
                className="medical-input py-1.5 pl-9 text-xs"
              />
            </div>
            <select
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs"
            >
              <option value="tous">Toutes prescriptions</option>
              <option value="en_attente">En attente de délivrance</option>
              <option value="delivre">Déjà délivrées</option>
            </select>
          </div>

          {loading ? (
            <LoadingState />
          ) : rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={Pill} title="Aucune ordonnance trouvée" description="Essayez une autre recherche." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold tracking-wide text-[#556C69] uppercase">
                  <tr>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Médicament &amp; Posologie</th>
                    <th className="px-4 py-3 text-center">Quantité</th>
                    <th className="px-4 py-3 text-right">Délivrance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8E5]">
                  {rows.map((rx) => {
                    const isDone = Boolean(rx.date_delivrance)
                    return (
                      <tr key={rx.id} className="hover:bg-[#FAFBFB]">
                        <td className="px-4 py-3 align-top">
                          <p className="font-bold text-[#122624]">
                            {rx.patient?.nom} {rx.patient?.prenoms}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#556C69]">
                            <span className="font-mono text-[#0D5C54]">{rx.patient?.code_dossier}</span>
                            <ProtectionBadge mode={rx.patient?.protection_sociale} />
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#7B8F8C]">{rx.nom_centre}</p>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-bold text-[#122624]">{rx.nom_medicament}</p>
                          <p className="text-xs text-[#556C69]">{rx.forme_dosage}</p>
                          <p className="mt-1 text-xs font-medium text-[#0B3D37]">
                            {rx.posologie} · {rx.voie_administration} · {rx.duree}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-center align-top font-mono text-xs">
                          <span className="font-bold text-[#122624]">{rx.quantite_delivree}</span>
                          <span className="text-[#7B8F8C]"> / {rx.quantite_prescrite}</span>
                        </td>
                        <td className="px-4 py-3 text-right align-top">
                          {isDone ? (
                            <div className="inline-flex flex-col items-end">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                                <PackageCheck className="h-3.5 w-3.5" /> Délivré
                              </span>
                              <span className="mt-0.5 text-[10px] text-[#7B8F8C]">
                                {formatDateTime(rx.date_delivrance)}
                              </span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setDispenseItem(rx)
                                setQty(rx.quantite_prescrite)
                              }}
                              className="btn-primary py-1.5 text-xs"
                            >
                              Délivrer
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Top médicaments chart */}
        <section className="medical-card flex flex-col p-5 xl:col-span-4">
          <h2 className="text-base font-bold text-[#122624]">Médicaments les plus délivrés</h2>
          <p className="mb-4 text-xs text-[#556C69]">Cumul des unités remises aux patients</p>
          {topMeds.length === 0 ? (
            <EmptyState icon={Pill} title="Pas encore de données" />
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topMeds.slice(0, 7)} layout="vertical" margin={{ left: 0, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#556C69' }} />
                  <YAxis
                    dataKey="nom_medicament"
                    type="category"
                    width={120}
                    tick={{ fontSize: 11, fill: '#2C4340' }}
                  />
                  <Tooltip
                    formatter={(val) => [`${val} unités`, 'Délivrées']}
                    contentStyle={{ borderRadius: 12, borderColor: '#E2E8E5', fontSize: 12 }}
                  />
                  <Bar dataKey="total_delivre" fill="#0D5C54" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <Modal
        open={Boolean(dispenseItem)}
        onClose={() => setDispenseItem(null)}
        title="Valider la délivrance"
        subtitle={
          dispenseItem
            ? `${dispenseItem.nom_medicament} — ${dispenseItem.patient?.nom} ${dispenseItem.patient?.prenoms}`
            : ''
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleDispense} className="space-y-4">
          <p className="rounded-xl bg-[#FAFBFB] p-3 text-sm text-[#2C4340]">
            {dispenseItem?.posologie} · {dispenseItem?.voie_administration} · {dispenseItem?.duree}
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#2C4340]">
              Quantité délivrée (prescrite : {dispenseItem?.quantite_prescrite})
            </label>
            <input
              type="number"
              min={0}
              max={100}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="medical-input font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setDispenseItem(null)} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Validation...' : 'Confirmer la délivrance'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={medModalOpen}
        onClose={() => setMedModalOpen(false)}
        title="Ajouter un médicament au catalogue"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddMed} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Nom du médicament *</label>
            <input
              required
              value={newMed.nom_medicament}
              onChange={(e) => setNewMed({ ...newMed, nom_medicament: e.target.value })}
              className="medical-input"
              placeholder="Ex. Cefixime"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Forme &amp; dosage *</label>
            <input
              required
              value={newMed.forme_dosage}
              onChange={(e) => setNewMed({ ...newMed, forme_dosage: e.target.value })}
              className="medical-input"
              placeholder="Ex. 200 mg — Comprimé"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMedModalOpen(false)} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" className="btn-primary">
              Ajouter
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
