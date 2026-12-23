import { useState } from 'react'
import {
  Activity,
  BarChart3,
  ClipboardPlus,
  FlaskConical,
  LogOut,
  Menu,
  MessageSquareHeart,
  Pill,
  Receipt,
  Settings,
  ShieldCheck,
  Stethoscope,
  X,
} from 'lucide-react'
import { SiteBadge } from './ui'

const ROLE_NAV = {
  ACCUEIL: [{ id: 'ACCUEIL', label: 'Accueil & Arrivées', icon: ClipboardPlus }],
  PRATICIEN: [{ id: 'PRATICIEN', label: 'Consultations & Dossiers', icon: Stethoscope }],
  LABORATOIRE: [{ id: 'LABORATOIRE', label: 'Laboratoire & CDIP', icon: FlaskConical }],
  PHARMACIE: [{ id: 'PHARMACIE', label: 'Pharmacie & Délivrance', icon: Pill }],
  CAISSE: [{ id: 'CAISSE', label: 'Caisse & Facturation', icon: Receipt }],
  DIRECTION: [
    { id: 'DIRECTION', label: 'Tableau de bord', icon: BarChart3 },
  ],
  ADMIN: [
    { id: 'ADMIN', label: 'Administration', icon: Settings },
    { id: 'DIRECTION', label: 'Rapports Direction', icon: BarChart3 },
    { id: 'ACCUEIL', label: 'Vue Accueil', icon: ClipboardPlus },
    { id: 'PRATICIEN', label: 'Vue Médecin', icon: Stethoscope },
    { id: 'LABORATOIRE', label: 'Vue Laboratoire', icon: FlaskConical },
    { id: 'PHARMACIE', label: 'Vue Pharmacie', icon: Pill },
    { id: 'CAISSE', label: 'Vue Caisse', icon: Receipt },
  ],
}

export function AppShell({ user, activeView, onChangeView, demoAccounts, onSwitchDemo, onLogout, onOpenAvis, children }) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const navItems = ROLE_NAV[user.role] || []

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0B3D37] text-white">
      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/12 text-[#F3D399] ring-1 ring-white/20">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-tight text-white">INP-HB Santé</p>
            <p className="text-[11px] text-white/70">Centres Centre &amp; Nord</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1 text-white/70 hover:bg-white/10 lg:hidden"
          aria-label="Fermer le menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main Nav */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
          Menu principal
        </p>
        {navItems.map((item) => {
          const Icon = item.icon
          const active = activeView === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onChangeView(item.id)
                setDrawerOpen(false)
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-semibold transition-all ${
                active
                  ? 'bg-white text-[#0B3D37] shadow-sm'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          )
        })}

        <div className="pt-3.5">
          <p className="mb-1 px-3 text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
            Qualité &amp; Patients
          </p>
          <button
            type="button"
            onClick={() => {
              onOpenAvis()
              setDrawerOpen(false)
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <MessageSquareHeart className="h-4 w-4 shrink-0 text-[#F3D399]" />
            <span>Avis patient anonyme</span>
          </button>
        </div>

        {/* Quick demo role switcher */}
        <div className="pt-3.5">
          <p className="mb-1 px-3 text-[10px] font-bold tracking-[0.14em] text-white/50 uppercase">
            Changer de profil (démo)
          </p>
          <select
            value={user.identifiant_connexion}
            onChange={(e) => {
              onSwitchDemo(e.target.value)
              setDrawerOpen(false)
            }}
            className="w-full rounded-xl border border-white/15 bg-white/10 px-2.5 py-2 text-xs font-medium text-white focus:border-[#F3D399] focus:outline-none"
          >
            {demoAccounts.map((acc) => (
              <option key={acc.identifiant_connexion} value={acc.identifiant_connexion} className="text-[#122624]">
                {acc.role_label} — {acc.nom_complet}
              </option>
            ))}
          </select>
        </div>
      </nav>

      {/* Footer user card */}
      <div className="border-t border-white/10 p-4">
        <div className="rounded-xl bg-white/8 p-3">
          <p className="truncate text-xs font-bold text-white">{user.nom_complet}</p>
          <p className="mt-0.5 text-[11px] text-[#F3D399]">{user.role}</p>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/10 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            Déconnexion
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#F6F8F7] lg:flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-black/40" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#E2E8E5] bg-white/90 px-4 py-3 backdrop-blur-md sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-[#E2E8E5] p-1.5 text-[#2C4340] lg:hidden"
              aria-label="Ouvrir le menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <SiteBadge nomCentre={user.nom_centre || 'Centre & Nord'} />
              <span className="hidden items-center gap-1 rounded-full bg-[#F6F8F7] px-2.5 py-0.5 text-xs font-medium text-[#556C69] sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0D5C54]" />
                Profil : <strong className="text-[#122624]">{user.role}</strong>
              </span>
            </div>
          </div>
          <div className="text-right text-xs text-[#556C69]">
            <p className="font-semibold text-[#122624]">{user.nom_complet}</p>
            <p className="hidden sm:block">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-7 sm:py-7">
          {children}
        </main>
      </div>
    </div>
  )
}
