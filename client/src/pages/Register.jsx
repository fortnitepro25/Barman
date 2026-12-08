import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function Register({ onSubmit, serverError, onRetry }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [barName, setBarName] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')

    if (password !== confirmPassword) {
      setFormError('Passwords do not match.')
      return
    }

    setSubmitting(true)

    try {
      await onSubmit({
        name: name.trim(),
        email: email.trim(),
        barName: barName.trim(),
        setupCode: setupCode.trim(),
        password,
      })
    } catch (error) {
      setFormError(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-card" aria-labelledby="register-title">
        <Link className="brand auth-brand" to="/register">
          <span className="brand-mark">B</span>
          <span>BARMAN<span className="brand-period">.</span></span>
        </Link>

        <div className="eyebrow">ACCOUNT / CREATE</div>
        <h1 id="register-title">Set up your venue.</h1>
        <p className="auth-description">Create an account to start managing your bar.</p>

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
            <span>YOUR NAME</span>
            <input
              name="name"
              autoComplete="name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>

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
            <span>VENUE NAME</span>
            <input
              name="barName"
              autoComplete="organization"
              required
              value={barName}
              onChange={(event) => setBarName(event.target.value)}
            />
          </label>

          <label className="field">
            <span>SETUP CODE</span>
            <input
              name="setupCode"
              autoComplete="off"
              required
              value={setupCode}
              onChange={(event) => setSetupCode(event.target.value)}
            />
          </label>

          <label className="field">
            <span>PASSWORD</span>
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          <label className="field">
            <span>CONFIRM PASSWORD</span>
            <input
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </label>

          <button className="button button-primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
            {!submitting && <ArrowRight size={16} />}
          </button>
        </form>

        <p className="auth-note">Ask your administrator for the setup code.</p>
        <p className="auth-switch">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </section>

      <p className="auth-footer">BARMAN VENUE MANAGEMENT SYSTEM</p>
    </main>
  )
}