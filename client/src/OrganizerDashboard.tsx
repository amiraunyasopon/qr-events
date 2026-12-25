import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import { ApiError, apiRequest, errorMessage } from './api'
import { attendanceCsv, csvFileName } from './csv'
import type { AttendeeCheckIn, EventItem } from './types'
import './App.css'

interface OrganizerDashboardProps {
  organizerKey: string
  onSignOut: () => void
}

interface AttendeeState {
  eventId: string
  records: AttendeeCheckIn[]
  error: string
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00`))
}

function OrganizerDashboard({ organizerKey, onSignOut }: OrganizerDashboardProps) {
  const [events, setEvents] = useState<EventItem[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [attendeeState, setAttendeeState] = useState<AttendeeState>({
    eventId: '',
    records: [],
    error: '',
  })
  const [attendeeRefresh, setAttendeeRefresh] = useState(0)
  const [apiError, setApiError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [removingCheckInId, setRemovingCheckInId] = useState('')
  const [copied, setCopied] = useState(false)
  const qrCodeRef = useRef<HTMLCanvasElement>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [location, setLocation] = useState('')
  const [notes, setNotes] = useState('')

  const refreshEvents = useCallback(async (preferSelectedId?: string) => {
    try {
      const nextEvents = await apiRequest<EventItem[]>('/api/events', {}, organizerKey)
      setEvents(nextEvents)
      setSelectedId((currentId) => {
        if (preferSelectedId && nextEvents.some((event) => event.id === preferSelectedId)) {
          return preferSelectedId
        }
        return nextEvents.some((event) => event.id === currentId)
          ? currentId
          : nextEvents[0]?.id ?? ''
      })
      setApiError('')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onSignOut()
      setApiError(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [organizerKey, onSignOut])

  useEffect(() => {
    let cancelled = false
    apiRequest<EventItem[]>('/api/events', {}, organizerKey)
      .then((nextEvents) => {
        if (cancelled) return
        setEvents(nextEvents)
        setSelectedId((currentId) =>
          nextEvents.some((event) => event.id === currentId)
            ? currentId
            : nextEvents[0]?.id ?? '',
        )
        setApiError('')
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) onSignOut()
        if (!cancelled) setApiError(errorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [organizerKey, onSignOut])

  useEffect(() => {
    if (!selectedId) return

    let cancelled = false
    apiRequest<AttendeeCheckIn[]>(
      `/api/events/${encodeURIComponent(selectedId)}/check-ins`,
      {},
      organizerKey,
    )
      .then((result) => {
        if (!cancelled) {
          setAttendeeState({ eventId: selectedId, records: result, error: '' })
        }
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) onSignOut()
        if (!cancelled) {
          setAttendeeState({ eventId: selectedId, records: [], error: errorMessage(error) })
        }
      })

    return () => {
      cancelled = true
    }
  }, [selectedId, organizerKey, onSignOut, attendeeRefresh])

  const attendees = attendeeState.eventId === selectedId ? attendeeState.records : []
  const attendeeError = attendeeState.eventId === selectedId ? attendeeState.error : ''
  const attendeeLoading = !!selectedId && attendeeState.eventId !== selectedId

  function showRequestError(error: unknown) {
    if (error instanceof ApiError && error.status === 401) onSignOut()
    setApiError(errorMessage(error))
  }

  const selectedEvent = events.find((event) => event.id === selectedId)
  const checkInUrl = selectedEvent
    ? `${window.location.origin}/check-in/${encodeURIComponent(selectedEvent.id)}`
    : ''

  const sortedEvents = [...events].sort((first, second) =>
    first.date.localeCompare(second.date) || first.name.localeCompare(second.name),
  )
  const openCount = events.filter((event) => event.status === 'open').length
  const closedCount = events.length - openCount

  function startCreate() {
    setEditingId(null)
    setName('')
    setDate('')
    setLocation('')
    setNotes('')
    setModalOpen(true)
  }

  function startEdit(event: EventItem) {
    setEditingId(event.id)
    setName(event.name)
    setDate(event.date)
    setLocation(event.location)
    setNotes(event.notes)
    setModalOpen(true)
  }

  async function saveEvent(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    setSaving(true)
    setApiError('')
    const fields = { name: name.trim(), date, location: location.trim(), notes: notes.trim() }
    try {
      const savedEvent = editingId
        ? await apiRequest<EventItem>(
          `/api/events/${encodeURIComponent(editingId)}`,
          { method: 'PATCH', body: JSON.stringify(fields) },
          organizerKey,
        )
        : await apiRequest<EventItem>(
          '/api/events',
          { method: 'POST', body: JSON.stringify(fields) },
          organizerKey,
        )
      setSelectedId(savedEvent.id)
      setModalOpen(false)
      await refreshEvents(savedEvent.id)
    } catch (error) {
      showRequestError(error)
    } finally {
      setSaving(false)
    }
  }

  async function toggleStatus(event: EventItem) {
    setApiError('')
    try {
      await apiRequest<EventItem>(
        `/api/events/${encodeURIComponent(event.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: event.status === 'open' ? 'closed' : 'open' }),
        },
        organizerKey,
      )
      await refreshEvents(event.id)
    } catch (error) {
      showRequestError(error)
    }
  }

  async function deleteEvent(event: EventItem) {
    const confirmed = window.confirm(
      `Delete "${event.name}" and its check-ins? This cannot be undone.`,
    )
    if (!confirmed) return

    setApiError('')
    try {
      await apiRequest<void>(
        `/api/events/${encodeURIComponent(event.id)}`,
        { method: 'DELETE' },
        organizerKey,
      )
      await refreshEvents()
    } catch (error) {
      showRequestError(error)
    }
  }

  async function removeCheckIn(event: EventItem, attendee: AttendeeCheckIn) {
    const confirmed = window.confirm(
      `Remove ${attendee.firstName} ${attendee.lastName} from "${event.name}"? They can check in again afterward.`,
    )
    if (!confirmed) return

    setRemovingCheckInId(attendee.id)
    setApiError('')
    try {
      const result = await apiRequest<{ attendanceCount: number }>(
        `/api/events/${encodeURIComponent(event.id)}/check-ins/${encodeURIComponent(attendee.id)}`,
        { method: 'DELETE' },
        organizerKey,
      )
      setAttendeeState((current) =>
        current.eventId === event.id
          ? { ...current, records: current.records.filter((record) => record.id !== attendee.id) }
          : current,
      )
      setEvents((currentEvents) =>
        currentEvents.map((currentEvent) =>
          currentEvent.id === event.id
            ? { ...currentEvent, attendanceCount: result.attendanceCount }
            : currentEvent,
        ),
      )
    } catch (error) {
      showRequestError(error)
    } finally {
      setRemovingCheckInId('')
    }
  }

  async function copyCheckInUrl() {
    try {
      await navigator.clipboard.writeText(checkInUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setApiError('Could not copy the check-in link. Select and copy it manually.')
    }
  }

  async function exportAttendeesCsv() {
    if (!selectedEvent) return

    setExporting(true)
    setApiError('')
    try {
      const currentAttendees = await apiRequest<AttendeeCheckIn[]>(
        `/api/events/${encodeURIComponent(selectedEvent.id)}/check-ins`,
        {},
        organizerKey,
      )
      setAttendeeState({ eventId: selectedEvent.id, records: currentAttendees, error: '' })
      setEvents((currentEvents) =>
        currentEvents.map((event) =>
          event.id === selectedEvent.id
            ? { ...event, attendanceCount: currentAttendees.length }
            : event,
        ),
      )

      const blob = new Blob([attendanceCsv(selectedEvent, currentAttendees)], {
        type: 'text/csv;charset=utf-8',
      })
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = csvFileName(selectedEvent.name, selectedEvent.date)
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch (error) {
      showRequestError(error)
    } finally {
      setExporting(false)
    }
  }

  function downloadQrCode() {
    const canvas = qrCodeRef.current
    if (!canvas || !selectedEvent) {
      setApiError('The event QR code is not ready to download yet.')
      return
    }

    canvas.toBlob((blob) => {
      if (!blob) {
        setApiError('Could not generate the QR image. Please try again.')
        return
      }

      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const fileName = selectedEvent.name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '')
        .toLowerCase() || 'event'
      link.href = objectUrl
      link.download = `${fileName}-check-in-qr.png`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    }, 'image/png')
  }

  return (
    <main className="app-shell">
      <section className="main-area" id="events">
        <header className="topbar">
          <a className="brand topbar-brand" href="/" aria-label="Eventide home">
            <span className="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg>
            </span>
            <span>eventide</span>
          </a>
          <div className="topbar-actions">
            <button className="button button-secondary sign-out-button" type="button" onClick={onSignOut}>Sign out</button>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">EVENT MANAGEMENT</div>
              <h1>Events</h1>
              <p className="page-subtitle">Create and manage the events you’re hosting.</p>
            </div>
            <button className="button button-primary" type="button" onClick={startCreate}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m-7-7h14" /></svg>
              Create event
            </button>
          </div>

          {apiError && <div className="storage-alert" role="alert">{apiError}</div>}

          <div className="stats-grid" aria-label="Event summary">
            <article className="stat-card">
              <div className="stat-icon stat-icon-purple"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg></div>
              <div><div className="stat-label">All events</div><div className="stat-value">{events.length}</div></div>
            </article>
            <article className="stat-card">
              <div className="stat-icon stat-icon-green"><span /></div>
              <div><div className="stat-label">Open</div><div className="stat-value">{openCount}</div></div>
            </article>
            <article className="stat-card">
              <div className="stat-icon stat-icon-gray"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></div>
              <div><div className="stat-label">Closed</div><div className="stat-value">{closedCount}</div></div>
            </article>
          </div>

          <div className="section-heading">
            <div>
              <h2>All events <span className="section-count">{events.length}</span></h2>
              <p>Manage your event details and check-in availability.</p>
            </div>
          </div>

          {loading && sortedEvents.length === 0 ? (
            <div className="empty-state"><p>Loading events…</p></div>
          ) : apiError && sortedEvents.length === 0 ? (
            <div className="empty-state">
              <h2>Couldn’t load your events</h2>
              <p>Check the API connection and try again.</p>
              <button className="button button-primary" type="button" onClick={() => void refreshEvents()}>Try again</button>
            </div>
          ) : sortedEvents.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg></div>
              <h2>Your first event starts here</h2>
              <p>Create an event to start organizing your check-in details.</p>
              <button className="button button-primary" type="button" onClick={startCreate}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m-7-7h14" /></svg>
                Create event
              </button>
            </div>
          ) : (
            <div className="event-layout">
              <div className="event-list" aria-label="Events">
                {sortedEvents.map((event) => (
                  <button
                    className={`event-row${selectedEvent?.id === event.id ? ' event-row-selected' : ''}`}
                    key={event.id}
                    type="button"
                    onClick={() => setSelectedId(event.id)}
                    aria-pressed={selectedEvent?.id === event.id}
                  >
                    <span className="event-date-tile">
                      <span>{new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(`${event.date}T12:00:00`))}</span>
                      <strong>{new Intl.DateTimeFormat('en-US', { day: '2-digit' }).format(new Date(`${event.date}T12:00:00`))}</strong>
                    </span>
                    <span className="event-row-copy">
                      <strong>{event.name}</strong>
                      <span>{formatDate(event.date)} · {event.attendanceCount} checked in</span>
                    </span>
                    <span className={`status-pill status-${event.status}`}><span />{event.status === 'open' ? 'Open' : 'Closed'}</span>
                    <svg className="row-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
                  </button>
                ))}
              </div>

              {selectedEvent && (
                <article className="event-detail">
                  <div className="detail-cover">
                    <div className="cover-orbit cover-orbit-one" />
                    <div className="cover-orbit cover-orbit-two" />
                    <div className="cover-date">
                      <span>{new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(`${selectedEvent.date}T12:00:00`))}</span>
                      <strong>{new Intl.DateTimeFormat('en-US', { day: '2-digit' }).format(new Date(`${selectedEvent.date}T12:00:00`))}</strong>
                    </div>
                    <span className="cover-caption">EVENT DETAILS</span>
                  </div>
                  <div className="detail-body">
                    <div className="detail-title-row">
                      <div>
                        <span className={`status-pill status-${selectedEvent.status}`}><span />{selectedEvent.status === 'open' ? 'Open' : 'Closed'}</span>
                        <h3>{selectedEvent.name}</h3>
                      </div>
                      <button className="icon-button" type="button" onClick={() => startEdit(selectedEvent)} aria-label={`Edit ${selectedEvent.name}`}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L19 8l-4-4L4 15v5Z" /></svg>
                      </button>
                    </div>
                    <div className="detail-meta">
                      <div className="meta-row">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg>
                        <span>{formatDate(selectedEvent.date)}</span>
                      </div>
                      <div className="meta-row">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm6-3a4 4 0 0 1 0 7m2 2a4 4 0 0 1 2 3v1" /></svg>
                        <span>{selectedEvent.attendanceCount} checked in</span>
                      </div>
                      {selectedEvent.location && <div className="meta-row">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
                        <span>{selectedEvent.location}</span>
                      </div>}
                    </div>
                    {selectedEvent.notes && (
                      <div className="notes-block">
                        <div className="notes-label">ABOUT THIS EVENT</div>
                        <p>{selectedEvent.notes}</p>
                      </div>
                    )}
                    <div className="check-in-link">
                      <div className="check-in-link-heading">
                        <div>
                          <div className="notes-label">ATTENDEE CHECK-IN LINK</div>
                          <a href={checkInUrl} target="_blank" rel="noreferrer">{checkInUrl}</a>
                        </div>
                        <button className="button button-secondary copy-link-button" type="button" onClick={() => void copyCheckInUrl()}>
                          {copied ? 'Copied' : 'Copy link'}
                        </button>
                      </div>
                      <div className="qr-code-panel">
                        <div className="qr-code-image">
                          <QRCodeCanvas
                            ref={qrCodeRef}
                            value={checkInUrl}
                            size={192}
                            level="M"
                            marginSize={4}
                            style={{ width: '100%', height: '100%' }}
                            title={`Check-in QR code for ${selectedEvent.name}`}
                          />
                        </div>
                        <div className="qr-code-copy">
                          <strong>Scan to check in</strong>
                          <p>Share or print this code for attendees.</p>
                          <button className="button button-secondary qr-download-button" type="button" onClick={downloadQrCode}>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" /></svg>
                            Download PNG
                          </button>
                        </div>
                      </div>
                    </div>
                    <section className="attendees-section" aria-label="Checked-in attendees">
                      <div className="attendees-heading">
                        <strong>Checked in</strong>
                        <div className="attendees-heading-actions">
                          <span>{selectedEvent.attendanceCount}</span>
                          <button
                            className="attendees-export"
                            type="button"
                            disabled={exporting || attendeeLoading}
                            onClick={() => void exportAttendeesCsv()}
                          >
                            {exporting ? 'Preparing…' : 'Export CSV'}
                          </button>
                          <button
                            className="attendees-refresh"
                            type="button"
                            onClick={() => {
                              void refreshEvents(selectedEvent.id)
                              setAttendeeRefresh((current) => current + 1)
                            }}
                          >
                            Refresh
                          </button>
                        </div>
                      </div>
                      {attendeeLoading ? (
                        <p className="attendees-empty">Loading attendees…</p>
                      ) : attendeeError ? (
                        <p className="attendees-error" role="alert">{attendeeError}</p>
                      ) : attendees.length === 0 ? (
                        <p className="attendees-empty">No attendees have checked in yet.</p>
                      ) : (
                        <ul className="attendee-list">
                          {attendees.map((attendee) => (
                            <li key={attendee.id}>
                              <span className="attendee-initials" aria-hidden="true">
                                {attendee.firstName.slice(0, 1)}{attendee.lastName.slice(0, 1)}
                              </span>
                              <span className="attendee-name">{attendee.firstName} {attendee.lastName}</span>
                              <time dateTime={attendee.checkedInAt}>
                                {new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(attendee.checkedInAt))}
                              </time>
                              <button
                                className="attendee-remove"
                                type="button"
                                disabled={removingCheckInId !== ''}
                                onClick={() => void removeCheckIn(selectedEvent, attendee)}
                                aria-label={`Remove ${attendee.firstName} ${attendee.lastName} check-in`}
                              >
                                {removingCheckInId === attendee.id ? 'Removing…' : 'Remove'}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                    <div className="detail-footer">
                      <span>Updated {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(selectedEvent.updatedAt))}</span>
                      <div className="detail-actions">
                        <button
                          className="button button-delete"
                          type="button"
                          onClick={() => deleteEvent(selectedEvent)}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3" /></svg>
                          Delete
                        </button>
                        <button
                          className={`button ${selectedEvent.status === 'open' ? 'button-danger' : 'button-secondary'}`}
                          type="button"
                          onClick={() => toggleStatus(selectedEvent)}
                        >
                          {selectedEvent.status === 'open' ? 'Close event' : 'Reopen event'}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}
            </div>
          )}
        </div>
      </section>

      {modalOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setModalOpen(false)
        }}>
          <section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title">
            <div className="modal-heading">
              <div>
                <div className="eyebrow">{editingId ? 'EVENT SETTINGS' : 'NEW EVENT'}</div>
                <h2 id="event-modal-title">{editingId ? 'Edit event' : 'Create an event'}</h2>
                <p>{editingId ? 'Update the details for your event.' : 'Add the basics. You can make changes later.'}</p>
              </div>
              <button className="icon-button modal-close" type="button" onClick={() => setModalOpen(false)} aria-label="Close dialog">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <form onSubmit={saveEvent}>
              <label className="form-field">
                <span>Event name <em>*</em></span>
                <input autoFocus maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Summer community meetup" />
              </label>
              <label className="form-field">
                <span>Event date <em>*</em></span>
                <input required type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label className="form-field">
                <span>Location <small>Optional</small></span>
                <input maxLength={120} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Add a venue or address" />
              </label>
              <label className="form-field">
                <span>Description <small>Optional</small></span>
                <textarea maxLength={500} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="A few details about your event" />
              </label>
              {apiError && <div className="form-error" role="alert">{apiError}</div>}
              <div className="modal-actions">
                <button className="button button-secondary" type="button" onClick={() => setModalOpen(false)}>Cancel</button>
                <button className="button button-primary" type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create event'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

export default OrganizerDashboard
