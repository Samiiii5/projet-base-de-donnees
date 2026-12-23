import { useCallback, useEffect, useState } from 'react'
import { api, getToken, setToken } from './lib/api'
import { AppShell } from './components/AppShell'
import { AvisPatientModal } from './components/AvisPatientModal'
import { PrintModal } from './components/PrintModal'
import { LoadingState, Toast } from './components/ui'
import { LoginPage } from './pages/LoginPage'
import { AccueilView } from './pages/AccueilView'
import { PraticienView } from './pages/PraticienView'
import { LaboratoireView } from './pages/LaboratoireView'
import { PharmacieView } from './pages/PharmacieView'
import { CaisseView } from './pages/CaisseView'
import { DirectionView } from './pages/DirectionView'
import { AdminView } from './pages/AdminView'

export default function App() {
  const [referentiels, setReferentiels] = useState(null)
  const [demoAccounts, setDemoAccounts] = useState([])
  const [user, setUser] = useState(null)
  const [activeView, setActiveView] = useState('')
  const [booting, setBooting] = useState(true)
  const [authLoading, setAuthLoading] = useState(false)

  const [toast, setToast] = useState(null)
  const [avisOpen, setAvisOpen] = useState(false)
  const [printState, setPrintState] = useState({ open: false, type: '', data: null })

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type })
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const id = setTimeout(() => setToast(null), 4200)
    return () => clearTimeout(id)
  }, [toast])

  useEffect(() => {
    async function boot() {
      try {
        const [refs, demos] = await Promise.all([
          api.get('/referentiels/'),
          api.get('/auth/demo-accounts/'),
        ])
        setReferentiels(refs)
        setDemoAccounts(demos)

        if (getToken()) {
          try {
            const me = await api.get('/auth/me/')
            setUser(me)
            setActiveView(me.role)
          } catch {
            setToken('')
          }
        }
      } catch (err) {
        notify(`Impossible de joindre le serveur API : ${err.message}`, 'error')
      } finally {
        setBooting(false)
      }
    }
    boot()
  }, [notify])

  const handleLogin = async (identifiant, motDePasse) => {
    setAuthLoading(true)
    try {
      const res = await api.post('/auth/login/', {
        identifiant_connexion: identifiant,
        mot_de_passe: motDePasse,
      })
      setToken(res.token)
      setUser(res.user)
      setActiveView(res.user.role)
      notify(`Bienvenue, ${res.user.nom_complet}.`)
    } finally {
      setAuthLoading(false)
    }
  }

  const handleDemoLogin = async (identifiant) => {
    setAuthLoading(true)
    try {
      const res = await api.post('/auth/demo-login/', {
        identifiant_connexion: identifiant,
      })
      setToken(res.token)
      setUser(res.user)
      setActiveView(res.user.role)
      notify(`Session ouverte : ${res.user.nom_complet} (${res.user.role}).`)
    } finally {
      setAuthLoading(false)
    }
  }

  const handleLogout = () => {
    setToken('')
    setUser(null)
    setActiveView('')
    notify('Vous êtes déconnecté(e).')
  }

  const handlePrint = (typeDocument, data) => {
    setPrintState({ open: true, type: typeDocument, data })
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7]">
        <LoadingState label="Initialisation d'INP-HB Santé..." />
      </div>
    )
  }

  return (
    <>
      {!user ? (
        <LoginPage
          demoAccounts={demoAccounts}
          onLogin={handleLogin}
          onDemoLogin={handleDemoLogin}
          onOpenAvis={() => setAvisOpen(true)}
          loading={authLoading}
        />
      ) : (
        <AppShell
          user={user}
          activeView={activeView}
          onChangeView={setActiveView}
          demoAccounts={demoAccounts}
          onSwitchDemo={handleDemoLogin}
          onLogout={handleLogout}
          onOpenAvis={() => setAvisOpen(true)}
        >
          {activeView === 'ACCUEIL' && (
            <AccueilView user={user} referentiels={referentiels} notify={notify} />
          )}
          {activeView === 'PRATICIEN' && (
            <PraticienView user={user} referentiels={referentiels} notify={notify} onPrint={handlePrint} />
          )}
          {activeView === 'LABORATOIRE' && (
            <LaboratoireView referentiels={referentiels} notify={notify} onPrint={handlePrint} />
          )}
          {activeView === 'PHARMACIE' && (
            <PharmacieView notify={notify} />
          )}
          {activeView === 'CAISSE' && (
            <CaisseView referentiels={referentiels} notify={notify} onPrint={handlePrint} />
          )}
          {activeView === 'DIRECTION' && (
            <DirectionView referentiels={referentiels} notify={notify} />
          )}
          {activeView === 'ADMIN' && (
            <AdminView referentiels={referentiels} notify={notify} onOpenAvis={() => setAvisOpen(true)} />
          )}
        </AppShell>
      )}

      <AvisPatientModal
        open={avisOpen}
        onClose={() => setAvisOpen(false)}
        centres={referentiels?.centres || []}
        onSubmitted={(msg) => notify(msg)}
      />

      <PrintModal
        open={printState.open}
        onClose={() => setPrintState({ open: false, type: '', data: null })}
        typeDocument={printState.type}
        data={printState.data}
        onPrinted={(msg) => notify(msg)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  )
}
