import { useCallback, useState } from 'react'
import AttendeeCheckIn from './AttendeeCheckIn'
import OrganizerDashboard from './OrganizerDashboard'
import OrganizerLogin from './OrganizerLogin'

function App() {
  const [organizerKey, setOrganizerKey] = useState('')
  const checkInMatch = window.location.pathname.match(/^\/check-in\/([^/]+)\/?$/)

  const signOut = useCallback(() => setOrganizerKey(''), [])

  if (checkInMatch) {
    return <AttendeeCheckIn eventId={checkInMatch[1]} />
  }

  if (!organizerKey) {
    return <OrganizerLogin onAuthenticated={setOrganizerKey} />
  }

  return <OrganizerDashboard organizerKey={organizerKey} onSignOut={signOut} />
}

export default App
