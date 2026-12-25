export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export type EventStatus = 'open' | 'closed'

export interface EventFields {
  name: string
  date: string
  location: string
  notes: string
}

export type EventPatch = Partial<EventFields> & { status?: EventStatus }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(
  body: Record<string, unknown>,
  key: string,
  maxLength: number,
  required: boolean,
): string | undefined {
  const value = body[key]
  if (value === undefined && !required) return undefined
  if (typeof value !== 'string') {
    throw new ValidationError(`${key} must be a string.`)
  }

  const trimmed = value.trim()
  if (required && !trimmed) {
    throw new ValidationError(`${key} is required.`)
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${key} must be at most ${maxLength} characters.`)
  }
  return trimmed
}

function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function validateEventFields(value: unknown): EventFields {
  if (!isRecord(value)) throw new ValidationError('Event details are required.')

  const name = readString(value, 'name', 80, true)!
  const date = readString(value, 'date', 10, true)!
  const location = readString(value, 'location', 120, false) ?? ''
  const notes = readString(value, 'notes', 500, false) ?? ''
  if (!isDateOnly(date)) throw new ValidationError('date must be a valid calendar date.')

  return { name, date, location, notes }
}

export function validateEventPatch(value: unknown): EventPatch {
  if (!isRecord(value)) throw new ValidationError('Event changes are required.')

  const patch: EventPatch = {}
  if ('name' in value) patch.name = readString(value, 'name', 80, true)!
  if ('date' in value) {
    const date = readString(value, 'date', 10, true)!
    if (!isDateOnly(date)) throw new ValidationError('date must be a valid calendar date.')
    patch.date = date
  }
  if ('location' in value) patch.location = readString(value, 'location', 120, false) ?? ''
  if ('notes' in value) patch.notes = readString(value, 'notes', 500, false) ?? ''
  if ('status' in value) {
    if (value.status !== 'open' && value.status !== 'closed') {
      throw new ValidationError('status must be open or closed.')
    }
    patch.status = value.status
  }
  if (Object.keys(patch).length === 0) {
    throw new ValidationError('Provide at least one supported event field.')
  }
  return patch
}

export interface AttendeeFields {
  firstName: string
  lastName: string
  normalizedFirstName: string
  normalizedLastName: string
}

export function normalizeName(value: string): string {
  return value.trim().normalize('NFKC').replace(/\s+/gu, ' ').toLocaleLowerCase('en-US')
}

export function validateAttendee(value: unknown): AttendeeFields {
  if (!isRecord(value)) throw new ValidationError('First and last name are required.')

  const firstName = readString(value, 'firstName', 80, true)!
  const lastName = readString(value, 'lastName', 80, true)!
  return {
    firstName,
    lastName,
    normalizedFirstName: normalizeName(firstName),
    normalizedLastName: normalizeName(lastName),
  }
}
