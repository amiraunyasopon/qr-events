import { timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import express, { type ErrorRequestHandler, type Request, type RequestHandler } from 'express'
import { ObjectId, type Db, type WithId } from 'mongodb'
import {
  ValidationError,
  validateAttendee,
  validateEventFields,
  validateEventPatch,
  type EventStatus,
} from './validation.js'
import { createRateLimiters } from './rateLimits.js'

interface EventRecord {
  name: string
  date: string
  location: string
  notes: string
  status: EventStatus
  createdAt: Date
  updatedAt: Date
}

type EventDocument = WithId<EventRecord>

interface CheckInRecord {
  eventId: ObjectId
  firstName: string
  lastName: string
  normalizedFirstName: string
  normalizedLastName: string
  checkedInAt: Date
}

type CheckInDocument = WithId<CheckInRecord>

function validId(value: string): boolean {
  return /^[\da-f]{24}$/i.test(value)
}

function requestId(request: Request): string | undefined {
  const value = request.params.id
  return typeof value === 'string' ? value : undefined
}

function eventResponse(event: EventDocument, attendanceCount: number) {
  return {
    id: event._id.toHexString(),
    name: event.name,
    date: event.date,
    location: event.location,
    notes: event.notes,
    status: event.status,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
    attendanceCount,
  }
}

function checkInResponse(checkIn: CheckInDocument) {
  return {
    id: checkIn._id.toHexString(),
    eventId: checkIn.eventId.toHexString(),
    firstName: checkIn.firstName,
    lastName: checkIn.lastName,
    checkedInAt: checkIn.checkedInAt.toISOString(),
  }
}

function organizerAuth(apiKey: string): RequestHandler {
  return (request, response, next) => {
    const authorization = request.header('authorization') ?? ''
    const provided = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
    const expectedBuffer = Buffer.from(apiKey)
    const providedBuffer = Buffer.from(provided)
    const valid =
      providedBuffer.length === expectedBuffer.length &&
      timingSafeEqual(providedBuffer, expectedBuffer)

    if (!valid) {
      response.status(401).json({ error: 'Organizer authentication required.' })
      return
    }
    next()
  }
}

export function createApp(
  db: Db,
  organizerApiKey: string,
  clientDist?: string,
  trustProxyHops = 0,
) {
  const app = express()
  const events = db.collection<EventRecord>('events')
  const checkIns = db.collection<CheckInRecord>('check-ins')
  const requireOrganizer = organizerAuth(organizerApiKey)
  const rateLimiters = createRateLimiters()
  const parseJson = express.json({ limit: '32kb' })

  app.disable('x-powered-by')
  app.set('trust proxy', trustProxyHops)

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' })
  })

  app.get('/api/events', rateLimiters.organizer, requireOrganizer, async (_request, response) => {
    const [eventDocuments, counts] = await Promise.all([
      events.find().sort({ date: 1, name: 1 }).toArray(),
      checkIns.aggregate<{ _id: ObjectId; count: number }>([
        { $group: { _id: '$eventId', count: { $sum: 1 } } },
      ]).toArray(),
    ])
    const countByEvent = new Map(counts.map((item) => [item._id.toHexString(), item.count]))
    response.json(eventDocuments.map((event) => eventResponse(
      event,
      countByEvent.get(event._id.toHexString()) ?? 0,
    )))
  })

  app.post('/api/events', rateLimiters.organizer, parseJson, requireOrganizer, async (request, response) => {
    const fields = validateEventFields(request.body)
    const now = new Date()
    const event: EventRecord = {
      ...fields,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    }
    const result = await events.insertOne(event)
    const created = await events.findOne({ _id: result.insertedId })
    if (!created) throw new Error('Created event could not be loaded.')
    response.status(201).json(eventResponse(created, 0))
  })

  app.patch('/api/events/:id', rateLimiters.organizer, parseJson, requireOrganizer, async (request, response) => {
    const id = requestId(request)
    if (!id || !validId(id)) {
      response.status(400).json({ error: 'Invalid event ID.' })
      return
    }

    const patch = validateEventPatch(request.body)
    const result = await events.updateOne(
      { _id: new ObjectId(id) },
      { $set: { ...patch, updatedAt: new Date() } },
    )
    if (result.matchedCount === 0) {
      response.status(404).json({ error: 'Event not found.' })
      return
    }
    const event = await events.findOne({ _id: new ObjectId(id) })
    if (!event) {
      response.status(404).json({ error: 'Event not found.' })
      return
    }
    const attendanceCount = await checkIns.countDocuments({ eventId: event._id })
    response.json(eventResponse(event, attendanceCount))
  })

  app.delete('/api/events/:id', rateLimiters.organizer, requireOrganizer, async (request, response) => {
    const id = requestId(request)
    if (!id || !validId(id)) {
      response.status(400).json({ error: 'Invalid event ID.' })
      return
    }

    const eventId = new ObjectId(id)
    const existing = await events.findOne({ _id: eventId }, { projection: { _id: 1 } })
    if (!existing) {
      response.status(404).json({ error: 'Event not found.' })
      return
    }

    await checkIns.deleteMany({ eventId })
    await events.deleteOne({ _id: eventId })
    response.status(204).end()
  })

  app.get('/api/events/:id/check-ins', rateLimiters.organizer, requireOrganizer, async (request, response) => {
    const id = requestId(request)
    if (!id || !validId(id)) {
      response.status(400).json({ error: 'Invalid event ID.' })
      return
    }

    const eventId = new ObjectId(id)
    const exists = await events.findOne({ _id: eventId }, { projection: { _id: 1 } })
    if (!exists) {
      response.status(404).json({ error: 'Event not found.' })
      return
    }
    const checkInDocuments = await checkIns.find({ eventId }).sort({ checkedInAt: -1 }).toArray()
    response.json(checkInDocuments.map(checkInResponse))
  })

  app.delete(
    '/api/events/:id/check-ins/:checkInId',
    rateLimiters.organizer,
    requireOrganizer,
    async (request, response) => {
      const eventIdValue = request.params.id
      const checkInIdValue = request.params.checkInId
      if (
        typeof eventIdValue !== 'string' ||
        !validId(eventIdValue) ||
        typeof checkInIdValue !== 'string' ||
        !validId(checkInIdValue)
      ) {
        response.status(400).json({ error: 'Invalid event or check-in ID.' })
        return
      }

      const eventId = new ObjectId(eventIdValue)
      const eventExists = await events.findOne({ _id: eventId }, { projection: { _id: 1 } })
      if (!eventExists) {
        response.status(404).json({ error: 'Event not found.' })
        return
      }

      const deletion = await checkIns.deleteOne({
        _id: new ObjectId(checkInIdValue),
        eventId,
      })
      if (deletion.deletedCount === 0) {
        response.status(404).json({ error: 'Check-in not found for this event.' })
        return
      }

      const attendanceCount = await checkIns.countDocuments({ eventId })
      response.json({ attendanceCount })
    },
  )

  app.get('/api/public/events/:id', rateLimiters.publicEventLookup, async (request, response) => {
    const id = requestId(request)
    if (!id || !validId(id)) {
      response.status(400).json({ error: 'Invalid event link.' })
      return
    }

    const event = await events.findOne(
      { _id: new ObjectId(id) },
      { projection: { _id: 1, name: 1, date: 1, status: 1 } },
    )
    if (!event) {
      response.status(404).json({ error: 'This event could not be found.' })
      return
    }
    response.json({
      id: event._id.toHexString(),
      name: event.name,
      date: event.date,
      status: event.status,
    })
  })

  app.post('/api/public/events/:id/check-ins', rateLimiters.checkIn, parseJson, async (request, response) => {
    const id = requestId(request)
    if (!id || !validId(id)) {
      response.status(400).json({ error: 'Invalid event link.' })
      return
    }

    const eventId = new ObjectId(id)
    const event = await events.findOne({ _id: eventId }, { projection: { status: 1 } })
    if (!event) {
      response.status(404).json({ error: 'This event could not be found.' })
      return
    }
    if (event.status !== 'open') {
      response.status(409).json({ error: 'Check-in for this event is closed.' })
      return
    }

    const attendee = validateAttendee(request.body)
    const checkIn: CheckInRecord = {
      eventId,
      ...attendee,
      checkedInAt: new Date(),
    }

    try {
      const result = await checkIns.insertOne(checkIn)
      const created = await checkIns.findOne({ _id: result.insertedId })
      if (!created) throw new Error('Created attendee check-in could not be loaded.')
      response.status(201).json(checkInResponse(created))
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
        response.status(409).json({ error: 'This name has already checked in to this event.' })
        return
      }
      throw error
    }
  })

  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'API route not found.' })
  })

  if (clientDist && existsSync(resolve(clientDist, 'index.html'))) {
    app.use(express.static(clientDist))
    app.get(/.*/, (request, response, next) => {
      if (request.path.startsWith('/api/')) {
        next()
        return
      }
      response.sendFile(resolve(clientDist, 'index.html'))
    })
  }

  const handleError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof ValidationError) {
      response.status(400).json({ error: error.message })
      return
    }
    console.error(error)
    response.status(500).json({ error: 'An unexpected server error occurred.' })
  }
  app.use(handleError)

  return app
}
