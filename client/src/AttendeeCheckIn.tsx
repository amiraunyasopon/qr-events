import { useEffect, useState, type FormEvent } from 'react'
import { apiRequest, errorMessage } from './api'
import type { AttendeeCheckIn as CheckIn, PublicEvent } from './types'

interface AttendeeCheckInProps {
  eventId: string
}

function displayDate(date: string) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00`))
}

function AttendeeCheckIn({ eventId }: AttendeeCheckInProps) {
  const [event, setEvent] = useState<PublicEvent | null>(null)
  const [loading, setLoading] = useState(true)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [checkedInAt, setCheckedInAt] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    apiRequest<PublicEvent>(`/api/public/events/${encodeURIComponent(eventId)}`)
      .then((result) => {
        if (!cancelled) setEvent(result)
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(errorMessage(loadError))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [eventId])

  async function submitCheckIn(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault()
    if (!event) return

    setSubmitting(true)
    setError('')
    try {
      const result = await apiRequest<CheckIn>(
        `/api/public/events/${encodeURIComponent(event.id)}/check-ins`,
        {
          method: 'POST',
          body: JSON.stringify({ firstName, lastName }),
        },
      )
      setCheckedInAt(result.checkedInAt)
    } catch (submitError) {
      setError(errorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="attendee-page">
      <div className="attendee-brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg>
        </span>
        <span>eventide</span>
      </div>
      <section className="attendee-card">
        {loading ? (
          <div className="attendee-loading" role="status">Loading event…</div>
        ) : checkedInAt ? (
          <div className="attendee-result">
            <div className="attendee-success-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg>
            </div>
            <div className="eyebrow">CHECK-IN COMPLETE</div>
            <h1>You’re on the list, {firstName}.</h1>
            <p>Your check-in for <strong>{event?.name}</strong> is confirmed.</p>
            <span className="attendee-date">{event && displayDate(event.date)}</span>
          </div>
        ) : error && !event ? (
          <div className="attendee-result">
            <div className="eyebrow">CHECK-IN UNAVAILABLE</div>
            <h1>We couldn’t open this event.</h1>
            <p className="form-error" role="alert">{error}</p>
          </div>
        ) : event?.status === 'closed' ? (
          <div className="attendee-result">
            <div className="eyebrow">CHECK-IN CLOSED</div>
            <h1>{event.name}</h1>
            <p>Check-in for this event is no longer available.</p>
            <span className="attendee-date">{displayDate(event.date)}</span>
          </div>
        ) : event ? (
          <>
            <div className="eyebrow">ATTENDEE CHECK-IN</div>
            <h1>{event.name}</h1>
            <p className="attendee-date">{displayDate(event.date)}</p>
            <p className="attendee-instruction">Enter your name below to check in.</p>
            <form className="attendee-form" onSubmit={submitCheckIn}>
              <label className="form-field">
                <span>First name</span>
                <input
                  autoComplete="given-name"
                  autoFocus
                  maxLength={80}
                  required
                  value={firstName}
                  onChange={(inputEvent) => setFirstName(inputEvent.target.value)}
                  placeholder="Your first name"
                />
              </label>
              <label className="form-field">
                <span>Last name</span>
                <input
                  autoComplete="family-name"
                  maxLength={80}
                  required
                  value={lastName}
                  onChange={(inputEvent) => setLastName(inputEvent.target.value)}
                  placeholder="Your last name"
                />
              </label>
              {error && <div className="form-error" role="alert">{error}</div>}
              <button className="button button-primary attendee-submit" type="submit" disabled={submitting}>
                {submitting ? 'Checking you in…' : 'Check in'}
              </button>
              <p className="attendee-note">Each first and last name can check in once for this event.</p>
            </form>
          </>
        ) : null}
      </section>
      <p className="attendee-footer">Powered by Eventide</p>
    </main>
  )
}

export default AttendeeCheckIn
