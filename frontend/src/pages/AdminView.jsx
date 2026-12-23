import { useCallback, useEffect, useState } from 'react'
import {
  Database,
  GitMerge,
  MessageSquareHeart,
  ShieldCheck,
  Star,
  UserPlus,
  Users,
} from 'lucide-react'
import { api } from '../lib/api'
import { formatDateTime } from '../lib/format'
import {
  EmptyState,
  LoadingState,
  Modal,
  PageHeader,
  SiteBadge,
} from '../components/ui'

export function AdminView({ referentiels, notify, onOpenAvis }) {
  const [tab, setTab] = useState('users')
  const [users, setUsers] = useState([])
  const [doublons, setDoublons] = useState([])
  const [audit, setAudit] = useState([])
  const [avis, setAvis] = useState([])
  const [schema, setSchema] = useState(null)
  const [loading, setLoading] = useState(true)

  const [userModalOpen, setUserModalOpen] = useState(false)
  const [userForm, setUserForm] = useState({
    nom_complet: '',
    identifiant_connexion: '',
    mot_de_passe: 'inphb2026',
    id_role: 1,
    id_centre: '',
    statut_compte: 'ACTIF',
  })

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [u, d, a, av, sc] = await Promise.all([
        api.get('/admin/utilisateurs/'),
        api.get('/admin/doublons/'),
        api.get('/admin/audit/'),
        api.get('/avis-patients/'),
        api.get('/admin/schema-stats/'),
      ])
      setUsers(u)
      setDoublons(d)
      setAudit(a)
      setAvis(av)
      setSchema(sc)
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleCreateUser = async (e) => {
    e.preventDefault()
    try {
      await api.post('/admin/utilisateurs/', {
        ...userForm,
        id_role: Number(userForm.id_role),
        id_centre: userForm.id_centre ? Number(userForm.id_centre) : null,
      })
      notify('Compte utilisateur créé avec succès.')
      setUserModalOpen(false)
      setUserForm({ nom_complet: '', identifiant_connexion: '', mot_de_passe: 'inphb2026', id_role: 1, id_centre: '', statut_compte: 'ACTIF' })
      loadAll()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const toggleUserStatus = async (u) => {
    const next = u.statut_compte === 'ACTIF' ? 'INACTIF' : 'ACTIF'
    try {
      await api.patch(`/admin/utilisateurs/${u.id_utilisateur}/`, { statut_compte: next })
      notify(`Compte ${u.identifiant_connexion} passé à ${next}.`)
      loadAll()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const handleMerge = async (sourceId, targetId) => {
    try {
      const res = await api.post('/admin/doublons/fusionner/', { source_id: sourceId, target_id: targetId })
      notify(res.detail)
      loadAll()
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div className="space-y-6 animate-enter">
      <PageHeader
        eyebrow="Module 7 · Administration & Gouvernance"
        title="Comptes, doublons, audit & avis patients"
        description="Gérez les droits d'accès des 7 rôles, fusionnez les doublons patients, consultez le journal d'audit et vérifiez les 12 tables du MLDR."
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onOpenAvis} className="btn-secondary text-xs">
              <MessageSquareHeart className="h-3.5 w-3.5" />
              Formulaire avis anonyme
            </button>
            <button type="button" onClick={() => setUserModalOpen(true)} className="btn-primary text-xs">
              <UserPlus className="h-3.5 w-3.5" />
              Nouveau compte
            </button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E2E8E5] bg-white p-1.5">
        {[
          { id: 'users', label: `Utilisateurs (${users.length})`, icon: Users },
          { id: 'doublons', label: `Doublons (${doublons.length})`, icon: GitMerge },
          { id: 'audit', label: `Journal d'audit (${audit.length})`, icon: ShieldCheck },
          { id: 'avis', label: `Avis patients (${avis.length})`, icon: MessageSquareHeart },
          { id: 'schema', label: `MLDR 12 tables`, icon: Database },
        ].map((t) => {
          const Icon = t.icon
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                tab === t.id ? 'bg-[#0D5C54] text-white shadow-sm' : 'text-[#556C69] hover:bg-[#F6F8F7] hover:text-[#122624]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {loading ? (
        <LoadingState />
      ) : (
        <>
          {tab === 'users' && (
            <section className="medical-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] text-xs font-semibold text-[#556C69] uppercase">
                    <tr>
                      <th className="px-4 py-3">Nom complet</th>
                      <th className="px-4 py-3">Identifiant</th>
                      <th className="px-4 py-3">Rôle</th>
                      <th className="px-4 py-3">Centre</th>
                      <th className="px-4 py-3">Statut</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5]">
                    {users.map((u) => (
                      <tr key={u.id_utilisateur} className="hover:bg-[#FAFBFB]">
                        <td className="px-4 py-3 font-bold text-[#122624]">{u.nom_complet}</td>
                        <td className="px-4 py-3 font-mono text-xs text-[#0D5C54]">{u.identifiant_connexion}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-md bg-[#EEF7F5] px-2 py-0.5 text-xs font-semibold text-[#0B3D37]">
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <SiteBadge nomCentre={u.nom_centre || 'Multi-centres'} />
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              u.statut_compte === 'ACTIF'
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'bg-stone-200 text-stone-700'
                            }`}
                          >
                            {u.statut_compte}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => toggleUserStatus(u)}
                            className="btn-secondary py-1 text-xs"
                          >
                            {u.statut_compte === 'ACTIF' ? 'Désactiver' : 'Activer'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === 'doublons' && (
            <section className="space-y-4">
              {doublons.length === 0 ? (
                <div className="medical-card p-6">
                  <EmptyState
                    icon={GitMerge}
                    title="Aucun doublon détecté"
                    description="Tous les dossiers patients sont uniques selon le nom normalisé, le matricule et le téléphone."
                  />
                </div>
              ) : (
                doublons.map((grp, idx) => (
                  <div key={idx} className="medical-card space-y-3 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
                        Doublon potentiel : {grp.critere}
                      </span>
                      {grp.patients.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => handleMerge(grp.patients[1].id_patient, grp.patients[0].id_patient)}
                          className="btn-primary py-1.5 text-xs"
                        >
                          <GitMerge className="h-3.5 w-3.5" />
                          Fusionner dans {grp.patients[0].code_dossier}
                        </button>
                      )}
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      {grp.patients.map((p, pidx) => (
                        <div
                          key={p.id_patient}
                          className={`rounded-xl border p-3.5 text-xs ${
                            pidx === 0 ? 'border-[#0D5C54]/40 bg-[#EEF7F5]/50' : 'border-amber-200 bg-amber-50/40'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-[#0D5C54]">{p.code_dossier}</span>
                            <span className="font-semibold text-[#556C69]">
                              {pidx === 0 ? 'Dossier conservé' : 'Dossier à fusionner'}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-[#122624]">
                            {p.nom} {p.prenoms}
                          </p>
                          <p className="mt-0.5 text-[#556C69]">
                            {p.age} ans · {p.contacts || 'Sans téléphone'} · {p.matricule_ou_carte_etudiant || 'Sans matricule'}
                          </p>
                          <p className="mt-0.5 text-[#7B8F8C]">{p.nb_visites ?? 0} visite(s) rattachée(s)</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {tab === 'audit' && (
            <section className="medical-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-[#E2E8E5] bg-[#FAFBFB] font-semibold text-[#556C69] uppercase">
                    <tr>
                      <th className="px-4 py-3">Date / Heure</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Utilisateur &amp; Rôle</th>
                      <th className="px-4 py-3">Cible</th>
                      <th className="px-4 py-3">Détails</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8E5]">
                    {audit.map((entry, idx) => (
                      <tr key={idx} className="hover:bg-[#FAFBFB]">
                        <td className="px-4 py-2.5 font-mono text-[#556C69]">{formatDateTime(entry.timestamp)}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                              entry.niveau === 'ALERTE'
                                ? 'bg-amber-50 text-amber-800'
                                : 'bg-[#EEF7F5] text-[#0B3D37]'
                            }`}
                          >
                            {entry.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <p className="font-semibold text-[#122624]">{entry.utilisateur}</p>
                          <p className="text-[10px] text-[#7B8F8C]">{entry.role} · {entry.centre}</p>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[#2C4340]">{entry.cible}</td>
                        <td className="px-4 py-2.5 text-[#556C69]">{entry.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === 'avis' && (
            <section className="grid gap-3 md:grid-cols-2">
              {avis.map((a) => (
                <div key={a.id_avis} className="medical-card p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`h-4 w-4 ${n <= a.note_satisfaction ? 'fill-[#C48A2C] text-[#C48A2C]' : 'text-stone-300'}`}
                        />
                      ))}
                    </div>
                    <SiteBadge nomCentre={a.nom_centre} />
                  </div>
                  <p className="mt-2 text-xs text-[#2C4340]">{a.commentaire || '—'}</p>
                  <p className="mt-2 text-[10px] text-[#7B8F8C]">Anonyme · {formatDateTime(a.date_avis)}</p>
                </div>
              ))}
            </section>
          )}

          {tab === 'schema' && schema && (
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {schema.tables.map((t) => (
                <div key={t.table} className="medical-card flex items-center justify-between p-4">
                  <div>
                    <p className="font-mono text-xs font-bold text-[#0B3D37]">{t.table}</p>
                    <p className="mt-0.5 text-xs text-[#556C69]">{t.role}</p>
                  </div>
                  <span className="rounded-lg bg-[#EEF7F5] px-2.5 py-1 font-mono text-sm font-bold text-[#0D5C54]">
                    {t.lignes}
                  </span>
                </div>
              ))}
            </section>
          )}
        </>
      )}

      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title="Créer un compte utilisateur"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Nom complet *</label>
            <input
              required
              value={userForm.nom_complet}
              onChange={(e) => setUserForm({ ...userForm, nom_complet: e.target.value })}
              className="medical-input"
              placeholder="Ex. Dr. Kouassi Armand"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Identifiant *</label>
              <input
                required
                value={userForm.identifiant_connexion}
                onChange={(e) => setUserForm({ ...userForm, identifiant_connexion: e.target.value })}
                className="medical-input font-mono"
                placeholder="ex. dr.armand"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Mot de passe initial</label>
              <input
                type="password"
                value={userForm.mot_de_passe}
                onChange={(e) => setUserForm({ ...userForm, mot_de_passe: e.target.value })}
                className="medical-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Rôle *</label>
              <select
                value={userForm.id_role}
                onChange={(e) => setUserForm({ ...userForm, id_role: e.target.value })}
                className="medical-input"
              >
                {(referentiels?.roles || []).map((r) => (
                  <option key={r.id_role} value={r.id_role}>{r.libelle_role}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2C4340]">Centre de rattachement</label>
              <select
                value={userForm.id_centre}
                onChange={(e) => setUserForm({ ...userForm, id_centre: e.target.value })}
                className="medical-input"
              >
                <option value="">Multi-centres (Direction / Admin)</option>
                {(referentiels?.centres || []).map((c) => (
                  <option key={c.id_centre} value={c.id_centre}>{c.nom_centre}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModalOpen(false)} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" className="btn-primary">
              Créer le compte
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
