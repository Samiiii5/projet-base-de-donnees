import { useState } from 'react'
import { MessageSquareHeart, Star, CheckCircle2 } from 'lucide-react'
import { api } from '../lib/api'
import { Modal } from './ui'

export function AvisPatientModal({ open, onClose, centres = [], onSubmitted }) {
  const [idCentre, setIdCentre] = useState(centres[0]?.id_centre || 1)
  const [note, setNote] = useState(5)
  const [hoverNote, setHoverNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.post('/avis-patients/', {
        id_centre: Number(idCentre || centres[0]?.id_centre || 1),
        note_satisfaction: note,
        commentaire: commentaire.trim(),
      })
      setDone(true)
      onSubmitted?.('Merci pour votre avis anonyme !')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const resetAndClose = () => {
    setDone(false)
    setCommentaire('')
    setNote(5)
    setError('')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={resetAndClose}
      title="Votre avis sur l'accueil et les soins"
      subtitle="Formulaire 100 % anonyme — aucune information personnelle n'est enregistrée."
      maxWidth="max-w-lg"
    >
      {done ? (
        <div className="flex flex-col items-center py-6 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h3 className="text-lg font-bold text-[#122624]">Merci pour votre contribution</h3>
          <p className="mt-1.5 max-w-sm text-sm text-[#556C69]">
            Votre retour anonyme aide la Direction des centres médicaux de l&apos;INP-HB à améliorer la qualité des soins.
          </p>
          <button type="button" onClick={resetAndClose} className="btn-primary mt-6">
            Fermer
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-xl bg-[#EEF7F5] px-3.5 py-2.5 text-xs text-[#0B3D37]">
            <MessageSquareHeart className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Cet avis n&apos;est relié à aucun dossier patient (table <code className="font-mono font-semibold">AVIS_PATIENT</code> indépendante).
            </span>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#2C4340] uppercase">
              Centre visité
            </label>
            <select
              value={idCentre}
              onChange={(e) => setIdCentre(e.target.value)}
              className="medical-input"
            >
              {(centres.length ? centres : [{ id_centre: 1, nom_centre: 'INP-HB Centre' }, { id_centre: 2, nom_centre: 'INP-HB Nord' }]).map((c) => (
                <option key={c.id_centre} value={c.id_centre}>
                  {c.nom_centre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold tracking-wide text-[#2C4340] uppercase">
              Note de satisfaction
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHoverNote(n)}
                  onMouseLeave={() => setHoverNote(0)}
                  onClick={() => setNote(n)}
                  className="rounded-xl p-1.5 transition-transform hover:scale-110"
                  aria-label={`${n} étoile${n > 1 ? 's' : ''}`}
                >
                  <Star
                    className={`h-8 w-8 transition-colors ${
                      n <= (hoverNote || note)
                        ? 'fill-[#C48A2C] text-[#C48A2C]'
                        : 'text-stone-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-semibold text-[#122624]">{note} / 5</span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#2C4340] uppercase">
              Commentaire ou suggestion (facultatif)
            </label>
            <textarea
              rows={3}
              value={commentaire}
              onChange={(e) => setCommentaire(e.target.value)}
              placeholder="Partagez librement votre expérience..."
              className="medical-input resize-none"
            />
          </div>

          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={resetAndClose} className="btn-secondary">
              Annuler
            </button>
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? 'Envoi...' : 'Envoyer mon avis anonyme'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
