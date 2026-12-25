import type { AttendeeCheckIn, EventItem } from './types'

function csvCell(value: string): string {
  const safeValue = /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value
  return `"${safeValue.replace(/"/g, '""')}"`
}

export function attendanceCsv(event: EventItem, attendees: AttendeeCheckIn[]): string {
  const rows = [
    ['Event Name', 'Event Date', 'First Name', 'Last Name', 'Checked In At'],
    ...attendees.map((attendee) => [
      event.name,
      event.date,
      attendee.firstName,
      attendee.lastName,
      attendee.checkedInAt,
    ]),
  ]

  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}

export function csvFileName(eventName: string, eventDate: string): string {
  const slug = eventName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'event'
  return `${slug}-${eventDate}-attendees.csv`
}
