import { Bell, CircleUserRound, LogOut, Moon, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function TopBar({ user, theme, onToggleTheme, onLogout, logoutPending, logoutError }) {
  return (
    <header className="topbar">
      <div className="topbar-brand-group">
        <Link className="brand" to="/dashboard">
          <span className="brand-mark">B</span>
          <span>BARMAN<span className="brand-period">.</span></span>
        </Link>

        <button
          className="theme-toggle icon-button"
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          aria-pressed={theme === 'dark'}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </div>

      <div className="topbar-center">
        <span className="online-indicator" />
        VENUE MANAGEMENT SYSTEM
        <span className="version">BUILD 0.1.0</span>
      </div>

      <div className="topbar-right">
        <button className="icon-button" aria-label="Notifications">
          <Bell size={17} />
        </button>

        <div className="user-chip">
          <CircleUserRound size={18} />
          <span>{user?.name || 'ACCOUNT'}</span>
        </div>

        <button
          className="button button-secondary logout-button"
          type="button"
          onClick={onLogout}
          disabled={logoutPending}
        >
          <LogOut size={15} />
          <span>{logoutPending ? 'SIGNING OUT' : 'SIGN OUT'}</span>
        </button>

        {logoutError && <span className="logout-error" role="alert">{logoutError}</span>}
      </div>
    </header>
  )
}