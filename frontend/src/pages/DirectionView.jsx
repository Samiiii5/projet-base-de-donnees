import { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  BarChart3,
  FlaskConical,
  MessageSquareHeart,
  Printer,
  ShieldAlert,
  Star,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../lib/api'
import { formatDate, formatFCFA, getMonthLabel } from '../lib/format'
import { LoadingState, PageHeader, StatCard } from '../components/ui'

const CHART_COLORS = ['#0D5C54', '#168C7D', '#C48A2C', '#0369A1', '#4338CA', '#7B8F8C']

export function DirectionView({ referentiels, notify }) {
  const [centre, setCentre] = useState('all')
  const [mois, setMois] = useState('all')
  const [activeTab, setActiveTab] = useState('tab42')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get(`/direction/dashboard/?centre=${centre}&mois=${mois}`)
      setData(res)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [centre, mois, notify])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  if (loading && !data) {
    return <LoadingState label="Consolidation des indicateurs Centre & Nord..." />
  }

  const kpis = data?.kpis || {}
  const tab42 = data?.tableau_42_labo || []
  const tab43 = data?.tableau_43_paludisme || {}
  const tab44 = data?.tableau_44_cdip || {}
  const tab45 = data?.tableau_45_redevances || []
  const avis = data?.avis_synthese || { moyenne: 0, total: 0, distribution: [], derniers: [] }

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        eyebrow="Module 6 · Direction & Responsables de centre"
        title="Tableau de bord consolidé & rapport mensuel"
        description="Pilotage stratégique des sites INP-HB Centre et Nord avec les 7 tranches d'âge officielles et les Tableaux 42 à 45."
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <select
              value={centre}
              onChange={(e) => setCentre(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs font-semibold"
            >
              <option value="all">Consolidé (Centre &amp; Nord)</option>
              {(referentiels?.centres || []).map((c) => (
                <option key={c.id_centre} value={String(c.id_centre)}>{c.nom_centre}</option>
              ))}
            </select>
            <select
              value={mois}
              onChange={(e) => setMois(e.target.value)}
              className="medical-input w-auto py-1.5 text-xs font-semibold"
            >
              <option value="all">Toutes périodes</option>
              {(data?.filtres?.mois_disponibles || []).map((m) => (
                <option key={m} value={m}>{getMonthLabel(m)}</option>
              ))}
            </select>
            <button type="button" onClick={() => window.print()} className="btn-secondary py-1.5 text-xs">
              <Printer className="h-3.5 w-3.5" />
              Imprimer rapport
            </button>
          </div>
        }
      />

      {/* Executive KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Visites totales"
          value={kpis.total_visites ?? 0}
          hint={`${kpis.total_patients_uniques ?? 0} patient(s) unique(s)`}
          icon={Users}
          accent="pine"
        />
        <StatCard
          label="Examens & Cotation B"
          value={`B ${kpis.total_b_labo ?? 0}`}
          hint={`${kpis.total_examens ?? 0} analyse(s) labo`}
          icon={FlaskConical}
          accent="indigo"
        />
        <StatCard
          label="Recettes totales"
          value={formatFCFA(kpis.total_recu_fcfa || 0)}
          hint={`Part struct. : ${formatFCFA(kpis.total_part_structure_fcfa || 0)}`}
          icon={Wallet}
          accent="emerald"
        />
        <StatCard
          label="Satisfaction anonyme"
          value={`${kpis.note_satisfaction_moyenne || '—'} / 5`}
          hint={`${kpis.nb_avis ?? 0} avis patients`}
          icon={MessageSquareHeart}
          accent="gold"
        />
      </div>

      {/* Charts: 7 age brackets + protection sociale */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="medical-card p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[#122624]">Répartition par les 7 tranches d&apos;âge officielles</h2>
              <p className="text-xs text-[#556C69]">0–4, 5–9, 10–14, 15–19, 20–24, 25–49 et 50 ans et plus</p>
            </div>
            <BarChart3 className="h-5 w-5 text-[#0D5C54]" />
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.repartition_ages || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#2C4340' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#556C69' }} />
                <Tooltip
                  formatter={(v) => [`${v} visite(s)`, 'Volume']}
                  contentStyle={{ borderRadius: 12, borderColor: '#E2E8E5', fontSize: 12 }}
                />
                <Bar dataKey="nb_visites" fill="#0D5C54" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="medical-card p-5 lg:col-span-5">
          <h2 className="text-base font-bold text-[#122624]">Couverture sociale des visites</h2>
          <p className="mb-3 text-xs text-[#556C69]">CMU, Assurance Privée AP, CMU + AP, Non Assuré, Indigent</p>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data?.repartition_protections || []}
                  dataKey="nb"
                  nameKey="mode"
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={72}
                  paddingAngle={3}
                >
                  {(data?.repartition_protections || []).map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 12, borderColor: '#E2E8E5', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            {(data?.repartition_protections || []).map((item, idx) => (
              <span key={item.mode} className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F8F7] px-2.5 py-0.5">
                <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS[idx % CHART_COLORS.length] }} />
                {item.mode}: <strong className="font-mono">{item.nb}</strong>
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* Official Monthly Report Tables 42, 43, 44, 45 */}
      <section className="medical-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8E5] px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-[#122624]">Aperçu des tableaux du rapport mensuel</h2>
            <p className="text-xs text-[#556C69]">Indicateurs réglementaires agrégés — aucune donnée clinique nominative</p>
          </div>
          <div className="no-print flex flex-wrap gap-1.5 rounded-xl bg-[#F6F8F7] p-1">
            {[
              { id: 'tab42', label: 'Tab. 42 · Labo & B' },
              { id: 'tab43', label: 'Tab. 43 · Paludisme' },
              { id: 'tab44', label: 'Tab. 44 · VIH / CDIP' },
              { id: 'tab45', label: 'Tab. 45 · Redevances' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  activeTab === t.id
                    ? 'bg-[#0D5C54] text-white shadow-sm'
                    : 'text-[#556C69] hover:text-[#122624]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5">
          {activeTab === 'tab42' && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold text-[#556C69] uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Spécialité laboratoire</th>
                    <th className="px-4 py-2.5 text-right">Examens</th>
                    <th className="px-4 py-2.5 text-right">Internes</th>
                    <th className="px-4 py-2.5 text-right">Extérieurs</th>
                    <th className="px-4 py-2.5 text-right">Total cotation B</th>
                    <th className="px-4 py-2.5 text-right">Valorisation (FCFA)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8E5]">
                  {tab42.map((row) => (
                    <tr key={row.specialite}>
                      <td className="px-4 py-2.5 font-semibold text-[#122624]">{row.specialite}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.nb_examens}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.internes}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.exterieurs}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-indigo-800">B {row.total_b}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatFCFA(row.montant_fcfa)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'tab43' && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="TDR Paludisme réalisés" value={tab43.tdr_realises ?? 0} hint={`${tab43.tdr_positifs ?? 0} positif(s)`} icon={Activity} accent="pine" />
              <StatCard label="Gouttes Épaisses" value={tab43.ge_realisees ?? 0} hint={`${tab43.ge_positives ?? 0} positive(s)`} icon={FlaskConical} accent="indigo" />
              <StatCard label="Taux de positivité" value={`${tab43.taux_positivite ?? 0} %`} hint="Sur TDR + GE" icon={ShieldAlert} accent="rose" />
              <StatCard label="MILDA distribuées" value={tab43.milda_distribues ?? 0} hint="Moustiquaires imprégnées" icon={Users} accent="emerald" />
            </div>
          )}

          {activeTab === 'tab44' && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="CDIP proposés" value={tab44.cdip_proposes ?? 0} icon={Activity} accent="sky" />
              <StatCard label="CDIP réalisés" value={tab44.cdip_realises ?? 0} icon={FlaskConical} accent="pine" />
              <StatCard label="Taux d'acceptation" value={`${tab44.cdip_acceptation_pct ?? 0} %`} icon={BarChart3} accent="emerald" />
              <StatCard label="Codes clients attribués" value={tab44.codes_clients_attribues ?? 0} hint="Suivi anonyme VIH" icon={ShieldAlert} accent="gold" />
            </div>
          )}

          {activeTab === 'tab45' && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold text-[#556C69] uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Nature de prestation</th>
                    <th className="px-4 py-2.5 text-right">Actes</th>
                    <th className="px-4 py-2.5 text-right">Total facturé</th>
                    <th className="px-4 py-2.5 text-right">Montant reçu</th>
                    <th className="px-4 py-2.5 text-right">Part structure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8E5]">
                  {tab45.map((row) => (
                    <tr key={row.nature_prestation}>
                      <td className="px-4 py-2.5 font-semibold text-[#122624]">{row.nature_prestation}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{row.nb_actes}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatFCFA(row.total_facture)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-800">{formatFCFA(row.montant_recu)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-[#A36F1E]">{formatFCFA(row.part_structure)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Anonymous Patient Satisfaction Synthesis */}
      <section className="medical-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#122624]">Synthèse des avis patients (100 % anonymes)</h2>
            <p className="text-xs text-[#556C69]">Retours collectés librement sans aucun lien avec les dossiers médicaux.</p>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-[#FBF1DF] px-3 py-1 text-sm font-bold text-[#8C5B12]">
            <Star className="h-4 w-4 fill-[#C48A2C] text-[#C48A2C]" />
            {avis.moyenne} / 5 ({avis.total} avis)
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {avis.derniers.map((a) => (
            <div key={a.id_avis} className="rounded-xl border border-[#E2E8E5] bg-[#FAFBFB] p-3.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`h-3.5 w-3.5 ${n <= a.note_satisfaction ? 'fill-[#C48A2C] text-[#C48A2C]' : 'text-stone-300'}`}
                    />
                  ))}
                </div>
                <span className="text-[11px] text-[#7B8F8C]">
                  {a.nom_centre} · {formatDate(a.date_avis)}
                </span>
              </div>
              <p className="mt-2 text-xs text-[#2C4340]">{a.commentaire || 'Aucun commentaire saisi.'}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
