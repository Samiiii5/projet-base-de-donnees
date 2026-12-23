import { useState } from 'react'
import {
  Activity,
  ArrowRight,
  BarChart3,
  ClipboardPlus,
  FlaskConical,
  Lock,
  MessageSquareHeart,
  Pill,
  Receipt,
  Settings,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react'

const ROLE_ICONS = {
  ACCUEIL: ClipboardPlus,
  PRATICIEN: Stethoscope,
  LABORATOIRE: FlaskConical,
  PHARMACIE: Pill,
  CAISSE: Receipt,
  DIRECTION: BarChart3,
  ADMIN: Settings,
}

const ROLE_COLORS = {
  ACCUEIL: 'bg-sky-50 text-sky-700 border-sky-200',
  PRATICIEN: 'bg-[#EEF7F5] text-[#0D5C54] border-[#C5E0DA]',
  LABORATOIRE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PHARMACIE: 'bg-teal-50 text-teal-700 border-teal-200',
  CAISSE: 'bg-amber-50 text-amber-800 border-amber-200',
  DIRECTION: 'bg-[#FBF1DF] text-[#9A6719] border-[#E8CF9C]',
  ADMIN: 'bg-stone-100 text-stone-800 border-stone-200',
}

export function LoginPage({ demoAccounts = [], onLogin, onDemoLogin, onOpenAvis, loading }) {
  const [identifiant, setIdentifiant] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [error, setError] = useState('')
  const [activeDemo, setActiveDemo] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    try {
      await onLogin(identifiant, motDePasse)
    } catch (err) {
      setError(err.message)
    }
  }

  const handleQuickDemo = async (account) => {
    setError('')
    setActiveDemo(account.identifiant_connexion)
    try {
      await onDemoLogin(account.identifiant_connexion)
    } catch (err) {
      setError(err.message)
      setActiveDemo('')
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F8F7] lg:grid lg:grid-cols-12">
      {/* Left architectural visual column */}
      <div className="relative hidden overflow-hidden bg-[#0B3D37] lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <img
          src="/images/inphb-medical-hero.jpg"
          alt="Pavillon du Centre Médical de l'INP-HB à Yamoussoukro"
          className="absolute inset-0 h-full w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#072A26] via-[#072A26]/65 to-[#072A26]/35" />

        <div className="relative z-10 p-10">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 backdrop-blur-md">
            <Activity className="h-4 w-4 text-[#F3D399]" />
            <span className="text-xs font-semibold tracking-wider text-white uppercase">
              INP-HB Santé · Yamoussoukro
            </span>
          </div>
        </div>

        <div className="relative z-10 space-y-6 p-10 text-white">
          <div className="space-y-3">
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight xl:text-[2.15rem]">
              Un parcours de soins fluide, coordonné et confidentiel.
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-white/85">
              Plateforme unique des Centres Médicaux <strong>INP-HB Centre</strong> et{' '}
              <strong>INP-HB Nord</strong> (24h/24, 7j/7) : accueil sans doublon, consultations,
              laboratoire, pharmacie, caisse et pilotage mensuel.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-white/15 pt-5 text-xs">
            <div>
              <p className="font-mono text-lg font-bold text-[#F3D399]">2 sites</p>
              <p className="text-white/75">Centre &amp; Nord</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold text-[#F3D399]">7 profils</p>
              <p className="text-white/75">Secret médical</p>
            </div>
            <div>
              <p className="font-mono text-lg font-bold text-[#F3D399]">12 tables</p>
              <p className="text-white/75">MLDR PostgreSQL</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right login & 1-click demo column */}
      <div className="flex flex-col justify-between px-6 py-8 sm:px-10 lg:col-span-7 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D5C54] text-white">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#0B3D37]">INP-HB Santé</p>
              <p className="text-[11px] text-[#556C69]">Centre &amp; Nord</p>
            </div>
          </div>
          <div className="hidden items-center gap-2 text-xs font-medium text-[#556C69] lg:flex">
            <ShieldCheck className="h-4 w-4 text-[#0D5C54]" />
            Cloisonnement strict par rôle · Connexion chiffrée
          </div>
          <button
            type="button"
            onClick={onOpenAvis}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#C5E0DA] bg-[#EEF7F5] px-3.5 py-1.5 text-xs font-semibold text-[#0B3D37] transition-colors hover:bg-[#DCF0EC]"
          >
            <MessageSquareHeart className="h-3.5 w-3.5" />
            Donner un avis anonyme
          </button>
        </div>

        <div className="mx-auto my-8 w-full max-w-2xl space-y-7">
          <div>
            <p className="text-xs font-bold tracking-wider text-[#0D5C54] uppercase">
              Espace Professionnel Sécurisé
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#122624] sm:text-3xl">
              Connexion aux Centres de Santé
            </h2>
            <p className="mt-1 text-sm text-[#556C69]">
              Identifiez-vous avec votre compte professionnel ou cliquez sur un profil de démonstration ci-dessous.
            </p>
          </div>

          {/* Standard Login Form */}
          <form onSubmit={handleSubmit} className="medical-card space-y-4 p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#2C4340] uppercase">
                  Identifiant
                </label>
                <input
                  type="text"
                  required
                  value={identifiant}
                  onChange={(e) => setIdentifiant(e.target.value)}
                  placeholder="ex. dr.konan"
                  className="medical-input"
                  autoComplete="username"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold tracking-wide text-[#2C4340] uppercase">
                  Mot de passe
                </label>
                <input
                  type="password"
                  required
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  placeholder="••••••••"
                  className="medical-input"
                  autoComplete="current-password"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm text-rose-800">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-[#7B8F8C]">
                Mot de passe démo standard : <code className="rounded bg-[#F6F8F7] px-1.5 py-0.5 font-mono text-[#2C4340]">inphb2026</code>
              </p>
              <button type="submit" disabled={loading} className="btn-primary">
                <Lock className="h-4 w-4" />
                {loading && !activeDemo ? 'Connexion...' : 'Se connecter'}
              </button>
            </div>
          </form>

          {/* 1-Click Quick Demo Selector for all 7 Roles */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold tracking-wider text-[#2C4340] uppercase">
                Accès rapide démonstration — 7 rôles métier
              </h3>
              <span className="text-[11px] font-medium text-[#7B8F8C]">Connexion en 1 clic</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {demoAccounts.map((acc) => {
                const Icon = ROLE_ICONS[acc.role] || Stethoscope
                const badgeColor = ROLE_COLORS[acc.role] || ROLE_COLORS.ADMIN
                const isBusy = loading && activeDemo === acc.identifiant_connexion
                return (
                  <button
                    key={acc.identifiant_connexion}
                    type="button"
                    disabled={loading}
                    onClick={() => handleQuickDemo(acc)}
                    className="group flex items-start gap-3 rounded-xl border border-[#E2E8E5] bg-white p-3.5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-[#0D5C54]/50 hover:shadow-md disabled:opacity-60"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${badgeColor}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-bold text-[#122624] group-hover:text-[#0D5C54]">
                          {acc.role_label}
                        </p>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#7B8F8C] transition-transform group-hover:translate-x-0.5 group-hover:text-[#0D5C54]" />
                      </div>
                      <p className="truncate text-xs text-[#556C69]">{acc.nom_complet}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-[#F6F8F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#2C4340]">
                          {acc.nom_centre}
                        </span>
                        <span className="rounded bg-[#EEF7F5] px-1.5 py-0.5 text-[10px] font-medium text-[#0B3D37]">
                          {isBusy ? 'Ouverture...' : acc.cloisonnement}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8E5] pt-4 text-xs text-[#7B8F8C]">
          <span>Master Data Science, Big Data &amp; IA (2026–2027) · INP-HB</span>
          <span>Architecture React + Tailwind · Django DRF · PostgreSQL</span>
        </footer>
      </div>
    </div>
  )
}
