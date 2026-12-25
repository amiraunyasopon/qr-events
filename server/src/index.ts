import 'dotenv/config'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MongoClient } from 'mongodb'
import { createApp } from './app.js'

const mongoUri = process.env.MONGODB_URI
const databaseName = process.env.MONGODB_DB || 'qr_events'
const organizerApiKey = process.env.ORGANIZER_API_KEY
const port = Number(process.env.PORT || 3001)
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0)

if (!mongoUri) throw new Error('MONGODB_URI is required.')
if (!organizerApiKey || organizerApiKey.length < 32) {
  throw new Error('ORGANIZER_API_KEY must be at least 32 characters long.')
}
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port.')
}
if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) {
  throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 5.')
}

const client = new MongoClient(mongoUri)
await client.connect()
const db = client.db(databaseName)
const checkIns = db.collection('check-ins')
await checkIns.createIndex(
  { eventId: 1, normalizedFirstName: 1, normalizedLastName: 1 },
  { unique: true, name: 'unique_attendee_name_per_event' },
)
await checkIns.createIndex({ eventId: 1, checkedInAt: -1 })

const serverDirectory = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const clientDist = resolve(serverDirectory, '../client/dist')
const app = createApp(db, organizerApiKey, clientDist, trustProxyHops)
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`QR Events API listening on port ${port}`)
})

async function shutdown() {
  server.close(async (error) => {
    await client.close()
    if (error) {
      console.error(error)
      process.exitCode = 1
    }
  })
}

process.on('SIGINT', () => void shutdown())
process.on('SIGTERM', () => void shutdown())
