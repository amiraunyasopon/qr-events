import { useState, type FormEvent } from 'react'
import './App.css'

type EventStatus = 'open' | 'closed'

interface EventItem {
  id: string
  name: string
  date: string
  location: string
  notes: string
  status: EventStatus
  createdAt: string
  updatedAt: string
}

interface StoredEvents {
  events: EventItem[]
  error: string
}

const STORAGE_KEY = 'qr-events.events.v1'

function isEventItem(value: unknown): value is EventItem {
  if (typeof value !== 'object' || value === null) return false

  const event = value as Record<string, unknown>
  return (
    typeof event.id === 'string' &&
    typeof event.name === 'string' &&
    typeof event.date === 'string' &&
    typeof event.location === 'string' &&
    typeof event.notes === 'string' &&
    (event.status === 'open' || event.status === 'closed') &&
    typeof event.createdAt === 'string' &&
    typeof event.updatedAt === 'string'
  )
}

function loadEvents(): StoredEvents {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { events: [], error: '' }

    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed) || !parsed.every(isEventItem)) {
      return { events: [], error: 'Saved events could not be read. Create an event to start fresh.' }
    }

    return { events: parsed, error: '' }
  } catch {
    return { events: [], error: 'Saved events could not be read. Create an event to start fresh.' }
  }
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${date}T12:00:00`))
}

function App() {
  const [initialData] = useState(loadEvents)
  const [events, setEvents] = useState(initialData.events)
  const [selectedId, setSelectedId] = useState(initialData.events[0]?.id ?? '')
  const [storageMessage, setStorageMessage] = useState(initialData.error)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [location, setLocation] = useState('')
  const [notes, setNotes] = useState('')

  function saveEvents(nextEvents: EventItem[]) {
    setEvents(nextEvents)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextEvents))
      setStorageMessage('')
    } catch {
      setStorageMessage('Changes could not be saved in this browser. Check available storage and try again.')
    }
  }

  const sortedEvents = [...events].sort((first, second) =>
    first.date.localeCompare(second.date) || first.name.localeCompare(second.name),
  )
  const selectedEvent = events.find((event) => event.id === selectedId) ?? sortedEvents[0]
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

  function saveEvent(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault()
    const now = new Date().toISOString()

    if (editingId) {
      saveEvents(
        events.map((event) =>
          event.id === editingId
            ? { ...event, name: name.trim(), date, location: location.trim(), notes: notes.trim(), updatedAt: now }
            : event,
        ),
      )
    } else {
      const newEvent: EventItem = {
        id: crypto.randomUUID(),
        name: name.trim(),
        date,
        location: location.trim(),
        notes: notes.trim(),
        status: 'open',
        createdAt: now,
        updatedAt: now,
      }
      saveEvents([...events, newEvent])
      setSelectedId(newEvent.id)
    }

    setModalOpen(false)
  }

  function toggleStatus(event: EventItem) {
    const now = new Date().toISOString()
    saveEvents(
      events.map((item) =>
        item.id === event.id
          ? { ...item, status: item.status === 'open' ? 'closed' : 'open', updatedAt: now }
          : item,
      ),
    )
  }

  function deleteEvent(event: EventItem) {
    const confirmed = window.confirm(
      `Delete "${event.name}"? This will permanently remove it from this browser.`,
    )
    if (!confirmed) return

    const remainingEvents = events.filter((item) => item.id !== event.id)
    saveEvents(remainingEvents)
    if (selectedId === event.id) {
      setSelectedId(remainingEvents[0]?.id ?? '')
    }
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/" aria-label="Eventide home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M7 3v3m10-3v3M4 9h16M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Z" /></svg>
          </span>
          <span>eventide</span>
        </a>

        <div className="sidebar-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          <a className="nav-item nav-item-active" href="#events" aria-current="page">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h7v7H4zm9 0h7v7h-7zM4 14h7v6H4zm9 0h7v6h-7z" /></svg>
            Events
            <span className="nav-count">{events.length}</span>
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="workspace-card">
            <span className="workspace-avatar">O</span>
            <span className="workspace-copy"><strong>Organizer</strong><small>Personal workspace</small></span>
            <span className="workspace-menu" aria-hidden="true">···</span>
          </div>
        </div>
      </aside>

      <section className="main-area" id="events">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>Events</strong></div>
          <div className="topbar-actions">
            <span className="local-badge"><span /> Local preview</span>
            <button className="avatar-button" type="button" aria-label="Organizer profile">O</button>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">YOUR WORKSPACE</div>
              <h1>Events</h1>
              <p className="page-subtitle">Create and manage the events you’re hosting.</p>
            </div>
            <button className="button button-primary" type="button" onClick={startCreate}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14m-7-7h14" /></svg>
              Create event
            </button>
          </div>

          {storageMessage && <div className="storage-alert" role="alert">{storageMessage}</div>}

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

          {sortedEvents.length === 0 ? (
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
                      <span>{formatDate(event.date)}</span>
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
              <div className="modal-actions">
                <button className="button button-secondary" type="button" onClick={() => setModalOpen(false)}>Cancel</button>
                <button className="button button-primary" type="submit">{editingId ? 'Save changes' : 'Create event'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  )
}

export default App
