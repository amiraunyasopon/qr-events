export type EventStatus = 'open' | 'closed'

export interface EventItem {
  id: string
  name: string
  date: string
  location: string
  notes: string
  status: EventStatus
  createdAt: string
  updatedAt: string
  attendanceCount: number
}

export interface PublicEvent {
  id: string
  name: string
  date: string
  status: EventStatus
}

export interface AttendeeCheckIn {
  id: string
  eventId: string
  firstName: string
  lastName: string
  checkedInAt: string
}
