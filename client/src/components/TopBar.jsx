import { Bell, CircleUserRound, LogOut } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function TopBar({ user, onLogout, logoutPending, logoutError }) {
  return (
    <header className="topbar">
      <Link className="brand" to="/dashboard">
        <span className="brand-mark">B</span>
        <span>BARMAN<span className="brand-period">.</span></span>
      </Link>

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