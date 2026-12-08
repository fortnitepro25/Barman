import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Login({ onSubmit, serverError, onRetry }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setFormError('')

    try {
      await onSubmit({ email: email.trim(), password })
    } catch (error) {
      setFormError(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card" aria-labelledby="login-title">
        <Link className="brand auth-brand" to="/login">
          <span className="brand-mark">B</span>
          <span>BARMAN<span className="brand-period">.</span></span>
        </Link>

        <div className="eyebrow">ACCOUNT / SIGN IN</div>
        <h1 id="login-title">Welcome back.</h1>
        <p className="auth-description">Sign in to manage your venue.</p>

        {(serverError || formError) && (
          <div className="auth-alert" role="alert">
            <span>{formError || serverError}</span>
            {serverError && (
              <button type="button" className="text-button" onClick={onRetry}>
                Retry connection
              </button>
            )}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <label className="field">
            <span>EMAIL</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>

          <label className="field">
            <span>PASSWORD</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          <button className="button button-primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
            {!submitting && <ArrowRight size={16} />}
          </button>
        </form>

        <p className="auth-switch">
          Setting up BARMAN? <Link to="/register">Create an account</Link>
        </p>
      </section>

      <p className="auth-footer">BARMAN VENUE MANAGEMENT SYSTEM</p>
    </main>
  )
}