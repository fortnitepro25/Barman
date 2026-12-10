import { useCallback, useEffect, useState } from 'react'
import {
  BrowserRouter,
  Navigate,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from 'react-router-dom'
import TopBar from './components/TopBar'
import Sidebar from './components/Sidebar'
import { api } from './api'
import { initialReservations, initialMenu, initialEvents } from './data/initialData'
import Login from './pages/Login'
import Register from './pages/Register'
import Dashboard from './pages/management/Dashboard'
import ReservationsPage from './pages/management/Reservations'
import MenuPage from './pages/management/Menu'
import EventsPage from './pages/management/Events'
import WebsiteStudio from './pages/management/WebsiteStudio'
import FloorPlan from './pages/management/FloorPlan'
import SettingsPage from './pages/management/Settings'
import PublicPreview from './pages/public/Home'

const THEME_STORAGE_KEY = 'barman-theme'

function getSavedTheme() {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light'
  } catch (error) {
    console.error('Unable to read the saved theme preference.', error)
    return 'light'
  }
}

function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()

  const [theme, setTheme] = useState(getSavedTheme)
  const [reservations, setReservations] = useState(initialReservations)
  const [menu, setMenu] = useState(initialMenu)
  const [events, setEvents] = useState(initialEvents)
  const [accent, setAccent] = useState('#a52a32')
  const [background, setBackground] = useState('#101112')
  const [user, setUser] = useState(null)
  const [bar, setBar] = useState(null)
  const [authStatus, setAuthStatus] = useState('loading')
  const [authError, setAuthError] = useState('')
  const [logoutError, setLogoutError] = useState('')
  const [logoutPending, setLogoutPending] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.theme = theme

    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch (error) {
      console.error('Unable to save the theme preference.', error)
    }
  }, [theme])

  const path = location.pathname

  const applySession = useCallback((session) => {
    setUser(session.user)
    setBar(session.bar)
    setAuthStatus('authenticated')
    setAuthError('')
  }, [])

  const handleSessionError = useCallback((error) => {
    setUser(null)
    setBar(null)

    if (error.status === 401) {
      setAuthStatus('unauthenticated')
      return
    }

    setAuthError(error.message)
    setAuthStatus('error')
  }, [])

  const checkSession = useCallback(async () => {
    setAuthStatus('loading')
    setAuthError('')

    try {
      applySession(await api.get('/auth/me'))
    } catch (error) {
      handleSessionError(error)
    }
  }, [applySession, handleSessionError])

  useEffect(() => {
    let active = true

    api.get('/auth/me')
      .then((session) => {
        if (active) applySession(session)
      })
      .catch((error) => {
        if (active) handleSessionError(error)
      })

    return () => {
      active = false
    }
  }, [applySession, handleSessionError])

  async function signIn(credentials) {
    const session = await api.post('/auth/login', credentials)
    setUser(session.user)
    setBar(session.bar)
    setAuthStatus('authenticated')
    setAuthError('')
    navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
  }

  async function signUp(details) {
    const session = await api.post('/auth/register', details)
    setUser(session.user)
    setBar(session.bar)
    setAuthStatus('authenticated')
    setAuthError('')
    navigate('/dashboard', { replace: true })
  }

  async function signOut() {
    if (logoutPending) return

    setLogoutPending(true)
    setLogoutError('')

    try {
      await api.post('/auth/logout', {})
      setUser(null)
      setBar(null)
      setAuthStatus('unauthenticated')
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(error.message)
    } finally {
      setLogoutPending(false)
    }
  }

  if (authStatus === 'loading') {
    return (
      <main className="auth-screen">
        <p className="auth-loading" role="status">Checking your session...</p>
      </main>
    )
  }

  if (!user) {
    if (path === '/register') {
      return (
        <Register
          onSubmit={signUp}
          serverError={authStatus === 'error' ? authError : ''}
          onRetry={checkSession}
        />
      )
    }

    if (path !== '/login') {
      return <Navigate to="/login" replace state={{ from: location }} />
    }

    return (
      <Login
        onSubmit={signIn}
        serverError={authStatus === 'error' ? authError : ''}
        onRetry={checkSession}
      />
    )
  }

  if (path === '/login' || path === '/register') {
    return <Navigate to="/dashboard" replace />
  }

  if (path === '/preview') {
    return (
      <PublicPreview
        menu={menu}
        events={events}
        accent={accent}
        background={background}
        navigate={navigate}
      />
    )
  }

  return (
    <div className="app-shell">
      <TopBar
        user={user}
        theme={theme}
        onToggleTheme={() => setTheme((currentTheme) => currentTheme === 'light' ? 'dark' : 'light')}
        onLogout={signOut}
        logoutPending={logoutPending}
        logoutError={logoutError}
      />

      <div className="app-body">
        <Sidebar currentPath={path} navigate={navigate} barName={bar?.name} />

        <main className="workspace">
          <div className="workspace-topline">
            <span>WORKSPACE / {path.slice(1).replaceAll('-', ' ').toUpperCase() || 'DASHBOARD'}</span>
            <span>THU 29 OCT 2026 <i /> LOCAL DEMO</span>
          </div>

          <div className="page-content">
            <Routes>
              <Route
                path="/"
                element={
                  <Dashboard
                    reservations={reservations}
                    menu={menu}
                    events={events}
                    userName={user.name}
                    navigate={navigate}
                  />
                }
              />

              <Route
                path="/dashboard"
                element={
                  <Dashboard
                    reservations={reservations}
                    menu={menu}
                    events={events}
                    userName={user.name}
                    navigate={navigate}
                  />
                }
              />

              <Route
                path="/reservations"
                element={
                  <ReservationsPage
                    reservations={reservations}
                    setReservations={setReservations}
                  />
                }
              />

              <Route
                path="/menu"
                element={<MenuPage menu={menu} setMenu={setMenu} />}
              />

              <Route
                path="/events"
                element={<EventsPage events={events} setEvents={setEvents} />}
              />

              <Route
                path="/website"
                element={
                  <WebsiteStudio
                    accent={accent}
                    setAccent={setAccent}
                    background={background}
                    setBackground={setBackground}
                    navigate={navigate}
                  />
                }
              />

              <Route path="/floor-plan" element={<FloorPlan />} />
              <Route path="/settings" element={<SettingsPage />} />

              <Route
                path="*"
                element={
                  <section className="not-found">
                    <div className="eyebrow">ERROR / 404</div>
                    <h1>PAGE NOT FOUND</h1>
                    <button
                      className="button button-primary"
                      onClick={() => navigate('/dashboard')}
                    >
                      Return to dashboard
                    </button>
                  </section>
                }
              />
            </Routes>
          </div>

          <footer className="workspace-footer">
            <span>BARMAN VENUE MANAGEMENT SYSTEM</span>
            <span>INTERFACE BUILD 0.1.0</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  )
}
