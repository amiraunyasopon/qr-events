import { useState, type FormEvent } from 'react'
import { apiRequest, errorMessage } from './api'

interface OrganizerLoginProps {
  onAuthenticated: (key: string) => void
}

function OrganizerLogin({ onAuthenticated }: OrganizerLoginProps) {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiRequest('/api/events', {}, key)
      onAuthenticated(key)
    } catch (signInError) {
      setError(errorMessage(signInError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="access-page">
      <section className="access-card">
        <a className="brand access-brand" href="/" aria-label="Eventide home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg>
          </span>
          <span>eventide</span>
        </a>
        <div className="eyebrow">ORGANIZER ACCESS</div>
        <h1>Welcome back</h1>
        <p>Enter your organizer key to manage your events.</p>
        <form onSubmit={signIn}>
          <label className="form-field">
            <span>Organizer key</span>
            <input
              autoComplete="current-password"
              autoFocus
              required
              type="password"
              value={key}
              onChange={(inputEvent) => setKey(inputEvent.target.value)}
              placeholder="Enter your organizer key"
            />
          </label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="button button-primary access-submit" type="submit" disabled={busy}>
            {busy ? 'Checking…' : 'Continue'}
          </button>
        </form>
      </section>
    </main>
  )
}

export default OrganizerLogin
