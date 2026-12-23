export function formatFCFA(amount) {
  const num = Number(amount || 0)
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(num))} FCFA`
}

export function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

export function formatTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export const STATUT_META = {
  EN_ATTENTE: {
    label: 'En attente',
    short: 'Attente',
    cls: 'bg-amber-50 text-amber-800 ring-amber-200',
    dot: 'bg-amber-500',
    step: 0,
  },
  EN_CONSULTATION: {
    label: 'En consultation',
    short: 'Consultation',
    cls: 'bg-sky-50 text-sky-800 ring-sky-200',
    dot: 'bg-sky-500',
    step: 1,
  },
  EN_EXAMEN: {
    label: 'En examen labo',
    short: 'Laboratoire',
    cls: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
    dot: 'bg-indigo-500',
    step: 2,
  },
  EN_PHARMACIE: {
    label: 'En pharmacie',
    short: 'Pharmacie',
    cls: 'bg-teal-50 text-teal-800 ring-teal-200',
    dot: 'bg-teal-500',
    step: 3,
  },
  EN_CAISSE: {
    label: 'En caisse',
    short: 'Caisse',
    cls: 'bg-orange-50 text-orange-800 ring-orange-200',
    dot: 'bg-orange-500',
    step: 4,
  },
  CLOTUREE: {
    label: 'Clôturée',
    short: 'Terminée',
    cls: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    dot: 'bg-emerald-600',
    step: 5,
  },
}

export const PROTECTION_META = {
  'Non Assuré': 'bg-stone-100 text-stone-700 ring-stone-200',
  CMU: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  'Assurance Privée AP': 'bg-sky-50 text-sky-800 ring-sky-200',
  'CMU + AP': 'bg-[#FBF1DF] text-[#8C5B12] ring-[#E8CF9C]',
  Indigent: 'bg-rose-50 text-rose-800 ring-rose-200',
}

export function getMonthLabel(ym) {
  if (!ym || ym === 'all') return 'Toutes périodes'
  const [y, m] = ym.split('-')
  const d = new Date(Number(y), Number(m) - 1, 1)
  const label = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}
