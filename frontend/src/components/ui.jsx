import { Check, Loader2, Lock, MapPin, ShieldCheck, X } from 'lucide-react'
import { PROTECTION_META, STATUT_META } from '../lib/format'

export function StatusBadge({ statut }) {
  const meta = STATUT_META[statut] || {
    label: statut,
    cls: 'bg-stone-100 text-stone-700 ring-stone-200',
    dot: 'bg-stone-400',
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${meta.cls}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  )
}

export function ProtectionBadge({ mode }) {
  const cls = PROTECTION_META[mode] || 'bg-stone-100 text-stone-700 ring-stone-200'
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}
    >
      {mode || 'Non Assuré'}
    </span>
  )
}

export function SiteBadge({ nomCentre }) {
  const isNord = (nomCentre || '').toLowerCase().includes('nord')
  const isMulti = (nomCentre || '').toLowerCase().includes('centre &') || (nomCentre || '').toLowerCase().includes('multi')
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
        isMulti
          ? 'bg-[#FBF1DF] text-[#8C5B12] ring-[#E8CF9C]'
          : isNord
            ? 'bg-sky-50 text-sky-800 ring-sky-200'
            : 'bg-[#EEF7F5] text-[#0B3D37] ring-[#C5E0DA]'
      }`}
    >
      <MapPin className="h-3 w-3 shrink-0" />
      {nomCentre || 'INP-HB'}
    </span>
  )
}

export function CloisonnementBanner({ title, message, tone = 'teal' }) {
  const tones = {
    teal: 'bg-[#EEF7F5] border-[#C5E0DA] text-[#0B3D37]',
    amber: 'bg-amber-50 border-amber-200 text-amber-900',
    slate: 'bg-stone-100 border-stone-200 text-stone-800',
  }
  const Icon = tone === 'amber' ? Lock : ShieldCheck
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${tones[tone] || tones.teal}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <span className="font-semibold">{title}</span>
        {message && <span className="ml-1.5 opacity-90">{message}</span>}
      </div>
    </div>
  )
}

const STEPS = [
  { key: 'ACCUEIL', label: 'Accueil' },
  { key: 'CONSULTATION', label: 'Consultation' },
  { key: 'LABO', label: 'Laboratoire' },
  { key: 'PHARMACIE', label: 'Pharmacie' },
  { key: 'CAISSE', label: 'Caisse' },
]

export function JourneyStepper({ statut, compact = false }) {
  const meta = STATUT_META[statut] || { step: 0 }
  const currentStep = meta.step

  if (compact) {
    return (
      <div className="flex items-center gap-1" title={`Étape actuelle : ${meta.label || statut}`}>
        {STEPS.map((st, idx) => {
          const done = currentStep > idx || statut === 'CLOTUREE'
          const active = currentStep === idx && statut !== 'CLOTUREE'
          return (
            <div key={st.key} className="flex items-center gap-1">
              <span
                className={`h-2 w-2 rounded-full transition-colors ${
                  done
                    ? 'bg-emerald-600'
                    : active
                      ? 'bg-[#0D5C54] ring-2 ring-[#0D5C54]/25'
                      : 'bg-stone-200'
                }`}
              />
              {idx < STEPS.length - 1 && (
                <span className={`h-0.5 w-2.5 rounded-full ${done ? 'bg-emerald-500' : 'bg-stone-200'}`} />
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {STEPS.map((st, idx) => {
        const done = currentStep > idx || statut === 'CLOTUREE'
        const active = currentStep === idx && statut !== 'CLOTUREE'
        return (
          <div key={st.key} className="flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-all ${
                done
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200'
                  : active
                    ? 'bg-[#0D5C54] text-white shadow-sm'
                    : 'bg-stone-100 text-stone-500'
              }`}
            >
              <span
                className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                  done
                    ? 'bg-emerald-600 text-white'
                    : active
                      ? 'bg-white/20 text-white'
                      : 'bg-stone-200 text-stone-600'
                }`}
              >
                {done ? <Check className="h-2.5 w-2.5" /> : idx + 1}
              </span>
              {st.label}
            </span>
            {idx < STEPS.length - 1 && (
              <span className={`h-px w-3 ${done ? 'bg-emerald-400' : 'bg-stone-300'}`} />
            )}
          </div>
        )
      })}
    </div>
  )
}

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && (
          <p className="mb-1 text-xs font-semibold tracking-wider text-[#0D5C54] uppercase">{eyebrow}</p>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-[#122624] sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-[#556C69]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  )
}

export function StatCard({ label, value, hint, icon: Icon, accent = 'pine' }) {
  const accents = {
    pine: 'bg-[#EEF7F5] text-[#0D5C54]',
    gold: 'bg-[#FBF1DF] text-[#A36F1E]',
    sky: 'bg-sky-50 text-sky-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
    indigo: 'bg-indigo-50 text-indigo-700',
    amber: 'bg-amber-50 text-amber-700',
  }
  return (
    <div className="medical-card flex items-start justify-between gap-3 p-4 transition-transform duration-150 hover:-translate-y-0.5 sm:p-5">
      <div className="min-w-0">
        <p className="text-xs font-semibold tracking-wide text-[#556C69] uppercase">{label}</p>
        <p className="tabular-nums mt-1.5 text-2xl font-bold tracking-tight text-[#122624]">{value}</p>
        {hint && <p className="mt-1 text-xs text-[#7B8F8C]">{hint}</p>}
      </div>
      {Icon && (
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${accents[accent] || accents.pine}`}>
          <Icon className="h-5 w-5" />
        </div>
      )}
    </div>
  )
}

export function LoadingState({ label = 'Chargement des données en cours...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-[#556C69]">
      <Loader2 className="h-6 w-6 animate-spin text-[#0D5C54]" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#CCD5D1] bg-[#FAFBFB] px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EEF7F5] text-[#0D5C54]">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-base font-semibold text-[#122624]">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-[#556C69]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-2xl', children, footer }) {
  if (!open) return null
  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#072A26]/45 p-4 backdrop-blur-[2px]">
      <div
        className={`animate-enter flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-[#E2E8E5] bg-white shadow-2xl ${maxWidth}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8E5] px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-[#122624]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-[#556C69]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#556C69] transition-colors hover:bg-[#F6F8F7] hover:text-[#122624]"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8E5] bg-[#FAFBFB] px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

export function Toast({ toast, onDismiss }) {
  if (!toast) return null
  const styles =
    toast.type === 'error'
      ? 'bg-rose-900 text-white border-rose-700'
      : toast.type === 'warning'
        ? 'bg-amber-900 text-white border-amber-700'
        : 'bg-[#0B3D37] text-white border-[#127468]'
  return (
    <div className="no-print fixed right-5 bottom-5 z-[60] max-w-sm animate-enter">
      <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-xl ${styles}`}>
        <span className="flex-1 font-medium">{toast.message}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded p-0.5 opacity-75 transition-opacity hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
