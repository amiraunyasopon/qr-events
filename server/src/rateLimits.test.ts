import assert from 'node:assert/strict'
import { once } from 'node:events'
import express from 'express'
import test from 'node:test'
import { createRateLimiters } from './rateLimits.js'

test('rate limiters enforce independent thresholds and return JSON 429 responses', async (t) => {
  const limiters = createRateLimiters({
    organizer: { windowMs: 60_000, limit: 2 },
    publicEventLookup: { windowMs: 60_000, limit: 2 },
    checkIn: { windowMs: 60_000, limit: 2 },
  })
  const app = express()
  app.get('/organizer', limiters.organizer, (_request, response) => response.sendStatus(204))
  app.get('/public-event', limiters.publicEventLookup, (_request, response) => response.sendStatus(204))
  app.post('/check-in', limiters.checkIn, (_request, response) => response.sendStatus(204))
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  })

  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.')
  const baseUrl = `http://127.0.0.1:${address.port}`

  for (const [path, method, expectedError] of [
    ['/organizer', 'GET', 'Too many organizer API requests. Please try again later.'],
    ['/public-event', 'GET', 'Too many event lookups. Please wait before trying again.'],
    ['/check-in', 'POST', 'Too many check-in attempts. Please wait before trying again.'],
  ] as const) {
    const options = { method }
    assert.equal((await fetch(`${baseUrl}${path}`, options)).status, 204)
    assert.equal((await fetch(`${baseUrl}${path}`, options)).status, 204)
    const limited = await fetch(`${baseUrl}${path}`, options)
    assert.equal(limited.status, 429)
    assert.equal(limited.headers.get('ratelimit-limit'), '2')
    assert.deepEqual(await limited.json(), { error: expectedError })
  }
})
