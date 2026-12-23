import { useState } from 'react'
import { Printer, X, FileCheck2 } from 'lucide-react'
import { api } from '../lib/api'
import { formatDate, formatDateTime, formatFCFA } from '../lib/format'

const DOC_TITLES = {
  FICHE_VISITE: 'Fiche de Visite Médicale',
  BILLET_ABSENCE: "Billet / Attestation d'Absence Étudiant",
  RESULTATS_EXAMENS: 'Bulletin de Résultats de Laboratoire',
  ORDONNANCE: 'Ordonnance Médicale',
  RECU_CAISSE: 'Reçu de Caisse & Quittance',
}

export function PrintModal({ open, onClose, typeDocument, data, onPrinted }) {
  const [joursRepos, setJoursRepos] = useState(2)
  const [motifAdmin, setMotifAdmin] = useState('Raison médicale (repos prescrit au Centre Médical INP-HB)')
  const [logging, setLogging] = useState(false)
  const [todayIso] = useState(() => new Date().toISOString())

  if (!open || !data) return null

  const { patient, visite, consultation, examens, prestations, praticien } = data
  const title = DOC_TITLES[typeDocument] || 'Document Médical'

  const handlePrint = async () => {
    try {
      setLogging(true)
      if (visite?.id_visite) {
        await api.post('/documents/', {
          id_visite: visite.id_visite,
          type_document: typeDocument,
        })
      }
      onPrinted?.(`Document "${title}" prêt à imprimer et journalisé.`)
    } catch {
      // still allow browser print preview
    } finally {
      setLogging(false)
      window.print()
    }
  }

  return (
    <div className="print-overlay fixed inset-0 z-[70] flex flex-col items-center overflow-y-auto bg-[#072A26]/60 p-4 backdrop-blur-xs sm:p-6">
      {/* Toolbar hidden during actual print */}
      <div className="no-print mb-4 flex w-full max-w-[820px] flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-3 shadow-lg">
        <div className="flex items-center gap-2.5">
          <FileCheck2 className="h-5 w-5 text-[#0D5C54]" />
          <div>
            <p className="text-sm font-bold text-[#122624]">Aperçu avant impression — {title}</p>
            <p className="text-xs text-[#556C69]">Impression sélective A4 · Confidentiel</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {typeDocument === 'BILLET_ABSENCE' && (
            <div className="flex items-center gap-2 rounded-lg bg-[#F6F8F7] px-3 py-1.5 text-xs">
              <label className="font-semibold text-[#2C4340]">Durée (jours) :</label>
              <input
                type="number"
                min={1}
                max={30}
                value={joursRepos}
                onChange={(e) => setJoursRepos(Math.max(1, Number(e.target.value) || 1))}
                className="w-14 rounded border border-[#CCD5D1] bg-white px-2 py-0.5 text-center font-mono"
              />
            </div>
          )}
          <button type="button" onClick={handlePrint} disabled={logging} className="btn-primary">
            <Printer className="h-4 w-4" />
            Imprimer / PDF
          </button>
          <button type="button" onClick={onClose} className="btn-secondary">
            <X className="h-4 w-4" />
            Fermer
          </button>
        </div>
      </div>

      {/* Actual A4 Sheet */}
      <div className="print-only-sheet w-full max-w-[820px] rounded-xl border border-[#E2E8E5] bg-white p-8 text-[#122624] shadow-2xl sm:p-10">
        {/* Official INP-HB Header */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-[#0D5C54] pb-5">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-[#0D5C54] uppercase">
              République de Côte d&apos;Ivoire · Institut National Polytechnique Félix Houphouët-Boigny
            </p>
            <h1 className="mt-1 text-xl font-extrabold text-[#0B3D37]">
              Centre Médical de l&apos;INP-HB — {visite?.nom_centre || 'INP-HB Centre'}
            </h1>
            <p className="text-xs text-[#556C69]">
              Service de santé universitaire 24h/24 · Yamoussoukro · BP 1093
            </p>
          </div>
          <div className="shrink-0 text-right">
            <span className="inline-block rounded-lg border border-[#0D5C54] bg-[#EEF7F5] px-3 py-1 text-xs font-bold text-[#0B3D37] uppercase">
              {title}
            </span>
            <p className="mt-1.5 font-mono text-xs text-[#556C69]">
              N° Ordre : #{visite?.numero_ordre || '—'}
            </p>
            <p className="text-xs text-[#556C69]">
              Édité le {formatDate(todayIso)}
            </p>
          </div>
        </header>

        {/* Identity Box (always administrative, no vital signs) */}
        <section className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 rounded-xl border border-[#E2E8E5] bg-[#FAFBFB] p-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#7B8F8C] uppercase">Patient</p>
            <p className="font-bold text-[#122624]">
              {patient?.nom} {patient?.prenoms}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#7B8F8C] uppercase">Dossier / Matricule</p>
            <p className="font-mono text-xs font-semibold">
              {patient?.code_dossier || `PAT-${patient?.id_patient}`}
              {patient?.matricule_ou_carte_etudiant ? ` · ${patient.matricule_ou_carte_etudiant}` : ''}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#7B8F8C] uppercase">Âge / Sexe</p>
            <p className="font-medium">
              {patient?.age ?? '—'} ans ({patient?.tranche_age || '—'}) · {patient?.sexe === 'F' ? 'Féminin' : 'Masculin'}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#7B8F8C] uppercase">Catégorie</p>
            <p className="font-medium">{patient?.categorie_patient || '—'}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#7B8F8C] uppercase">École / Classe / Service</p>
            <p className="font-medium">{patient?.ecole_departement_classe || patient?.service_personnel || '—'}</p>
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-wider text-[#7B8F8C] uppercase">Protection sociale</p>
            <p className="font-semibold text-[#0D5C54]">{patient?.protection_sociale || 'Non Assuré'}</p>
          </div>
        </section>

        {/* Body tailored to document type */}
        {typeDocument === 'BILLET_ABSENCE' && (
          <section className="mt-7 space-y-5 text-[15px] leading-relaxed">
            <p>
              Je soussigné(e), <strong>{praticien || consultation?.praticien || 'Le Médecin de garde'}</strong>,
              praticien au Centre Médical de l&apos;INP-HB ({visite?.nom_centre || 'Yamoussoukro'}), certifie avoir
              examiné ce jour l&apos;intéressé(e) susnommé(e).
            </p>
            <div className="rounded-xl border border-[#0D5C54]/30 bg-[#EEF7F5]/60 p-5">
              <p className="text-sm font-semibold text-[#0B3D37]">
                L&apos;état de santé de l&apos;intéressé(e) nécessite une dispense de cours / un repos médical de :
              </p>
              <p className="mt-2 text-2xl font-extrabold text-[#0D5C54]">
                {joursRepos} jour{joursRepos > 1 ? 's' : ''}
              </p>
              <p className="mt-2 text-sm text-[#2C4340]">
                À compter du <strong>{formatDate(visite?.date_heure_arrivee || todayIso)}</strong> inclus.
              </p>
              <p className="no-print mt-3 text-xs text-[#556C69]">
                Note administrative (sans divulgation du diagnostic — secret médical) :
              </p>
              <input
                type="text"
                value={motifAdmin}
                onChange={(e) => setMotifAdmin(e.target.value)}
                className="no-print medical-input mt-1 text-xs"
              />
              <p className="mt-2 text-xs italic text-[#556C69]">Motif administratif : {motifAdmin}</p>
            </div>
            <p className="text-sm text-[#556C69]">
              Attestation délivrée à la demande de l&apos;intéressé(e) pour servir et valoir ce que de droit auprès de la
              scolarité de son école ou de son service. <strong>Aucun diagnostic confidentiel ne figure sur ce document.</strong>
            </p>
          </section>
        )}

        {typeDocument === 'FICHE_VISITE' && (
          <section className="mt-6 space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#E2E8E5] p-3">
              <p><strong>Date d&apos;arrivée :</strong> {formatDateTime(visite?.date_heure_arrivee)}</p>
              <p><strong>Orientation :</strong> {visite?.service_orientation}</p>
              <p><strong>Type / Mode :</strong> {visite?.type_visite} · {visite?.mode_entree}</p>
              <p><strong>Motif :</strong> {visite?.motif}</p>
            </div>
            <p className="text-xs italic text-[#556C69]">
              Rappel réglementaire : les constantes d&apos;accueil (température, poids, tension artérielle) figurent exclusivement sur le carnet physique du patient.
            </p>
            {consultation && (
              <div className="space-y-2 rounded-lg border border-[#E2E8E5] p-4">
                <h2 className="text-xs font-bold tracking-wider text-[#0D5C54] uppercase">Synthèse de la consultation</h2>
                <p><strong>Praticien :</strong> {consultation.praticien}</p>
                {consultation.antecedents_medicaux && <p><strong>Antécédents médicaux :</strong> {consultation.antecedents_medicaux}</p>}
                {consultation.examen_physique && <p><strong>Examen physique :</strong> {consultation.examen_physique}</p>}
                <p><strong>Diagnostic retenu :</strong> <span className="font-bold">{consultation.diagnostic_retenu || '—'}</span></p>
                {consultation.conseils_hygieno_dietetiques && <p><strong>Conseils hygiéno-diététiques :</strong> {consultation.conseils_hygieno_dietetiques}</p>}
              </div>
            )}
            {consultation?.prescriptions?.length > 0 && (
              <div>
                <h2 className="mb-2 text-xs font-bold tracking-wider text-[#0D5C54] uppercase">Conduite à tenir (Prescriptions)</h2>
                <table className="w-full border-collapse border border-[#E2E8E5] text-xs">
                  <thead className="bg-[#EEF7F5] text-[#0B3D37]">
                    <tr>
                      <th className="border border-[#E2E8E5] px-3 py-2 text-left">Médicament</th>
                      <th className="border border-[#E2E8E5] px-3 py-2 text-left">Posologie</th>
                      <th className="border border-[#E2E8E5] px-3 py-2 text-left">Voie</th>
                      <th className="border border-[#E2E8E5] px-3 py-2 text-left">Durée</th>
                      <th className="border border-[#E2E8E5] px-3 py-2 text-right">Qté</th>
                    </tr>
                  </thead>
                  <tbody>
                    {consultation.prescriptions.map((rx, idx) => (
                      <tr key={idx}>
                        <td className="border border-[#E2E8E5] px-3 py-1.5 font-medium">{rx.nom_medicament} ({rx.forme_dosage})</td>
                        <td className="border border-[#E2E8E5] px-3 py-1.5">{rx.posologie}</td>
                        <td className="border border-[#E2E8E5] px-3 py-1.5">{rx.voie_administration}</td>
                        <td className="border border-[#E2E8E5] px-3 py-1.5">{rx.duree}</td>
                        <td className="border border-[#E2E8E5] px-3 py-1.5 text-right font-mono">{rx.quantite_prescrite}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {typeDocument === 'ORDONNANCE' && (
          <section className="mt-6 space-y-4">
            <p className="text-xs font-bold tracking-wider text-[#0D5C54] uppercase">
              Prescriptions médicales — Conduite à tenir
            </p>
            <div className="divide-y divide-[#E2E8E5] rounded-xl border border-[#E2E8E5]">
              {(consultation?.prescriptions || []).map((rx, idx) => (
                <div key={idx} className="flex items-start justify-between gap-4 p-4">
                  <div>
                    <p className="text-sm font-bold text-[#122624]">
                      {idx + 1}. {rx.nom_medicament} <span className="font-normal text-[#556C69]">— {rx.forme_dosage}</span>
                    </p>
                    <p className="mt-1 text-sm text-[#2C4340]">
                      {rx.posologie} · Voie {rx.voie_administration} · Pendant {rx.duree}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#EEF7F5] px-2.5 py-1 font-mono text-xs font-bold text-[#0D5C54]">
                    Qté : {rx.quantite_prescrite}
                  </span>
                </div>
              ))}
            </div>
            {consultation?.conseils_hygieno_dietetiques && (
              <div className="rounded-lg bg-[#FAFBFB] p-3.5 text-sm">
                <strong>Conseils :</strong> {consultation.conseils_hygieno_dietetiques}
              </div>
            )}
          </section>
        )}

        {typeDocument === 'RESULTATS_EXAMENS' && (
          <section className="mt-6">
            <h2 className="mb-3 text-xs font-bold tracking-wider text-[#0D5C54] uppercase">
              Résultats d&apos;examens biologiques &amp; complémentaires
            </h2>
            <table className="w-full border-collapse border border-[#E2E8E5] text-sm">
              <thead className="bg-[#EEF7F5] text-xs text-[#0B3D37]">
                <tr>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-left">Spécialité</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-left">Examen</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-left">Résultat</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-center">Cotation</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-center">MILDA / CDIP</th>
                </tr>
              </thead>
              <tbody>
                {(examens || []).map((ex, idx) => (
                  <tr key={idx}>
                    <td className="border border-[#E2E8E5] px-3 py-2 text-xs font-medium">{ex.specialite_labo}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2 font-semibold">{ex.type_examen}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2">{ex.resultat || 'En attente'}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2 text-center font-mono text-xs">B {ex.cotation_b}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2 text-center text-xs">
                      {ex.milda ? 'MILDA ✓' : ''} {ex.cdip_realise ? `CDIP (${ex.code_depistage_client || 'OK'})` : ex.cdip_propose ? 'CDIP proposé' : ''}
                      {!ex.milda && !ex.cdip_propose && !ex.cdip_realise ? '—' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {typeDocument === 'RECU_CAISSE' && (
          <section className="mt-6 space-y-4">
            <p className="text-xs italic text-[#556C69]">
              Document strictement administratif et financier — aucune donnée médicale ne figure sur ce reçu.
            </p>
            <table className="w-full border-collapse border border-[#E2E8E5] text-sm">
              <thead className="bg-[#EEF7F5] text-xs text-[#0B3D37]">
                <tr>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-left">Prestation</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-left">Couverture</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-right">Coût total</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-right">Part structure</th>
                  <th className="border border-[#E2E8E5] px-3 py-2 text-right">Montant reçu</th>
                </tr>
              </thead>
              <tbody>
                {(prestations || []).map((p, idx) => (
                  <tr key={idx}>
                    <td className="border border-[#E2E8E5] px-3 py-2 font-medium">{p.nature_prestation}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2">{p.mode_prise_en_charge}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2 text-right font-mono">{formatFCFA(p.cout_unitaire)}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2 text-right font-mono">{formatFCFA(p.part_structure)}</td>
                    <td className="border border-[#E2E8E5] px-3 py-2 text-right font-mono font-bold">{formatFCFA(p.montant_recu)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Signature Footer */}
        <footer className="mt-12 flex items-end justify-between border-t border-[#E2E8E5] pt-6 text-xs text-[#556C69]">
          <div>
            <p className="font-semibold text-[#122624]">INP-HB Santé · Yamoussoukro</p>
            <p>Document officiel généré depuis le système intégré des centres de santé.</p>
          </div>
          <div className="w-56 text-center">
            <p className="font-semibold text-[#122624]">Cachet et signature</p>
            <div className="mt-10 border-b border-dashed border-[#7B8F8C]" />
          </div>
        </footer>
      </div>
    </div>
  )
}
