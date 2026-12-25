# QR Events

A QR-based event check-in app built with React, Express, and MongoDB.

## Current features

- Organizer event creation, editing, closing/reopening, and deletion.
- A public check-in URL for each event.
- A downloadable PNG QR code for each event’s check-in URL.
- First- and last-name attendee check-in, stored in MongoDB and visible in the organizer dashboard.
- Organizer removal of accidental check-ins, persisted to MongoDB.
- A per-event CSV attendance report with attendee names and check-in timestamps.
- Duplicate attendee names are rejected per event using normalized names and a MongoDB unique index.
- Organizer API routes are protected by a single shared organizer key.
- API requests are rate-limited per IP: organizer routes (300 per 15 minutes), public event lookups (600 per minute), and check-in submissions (120 per minute). Limit responses use HTTP 429 with standard rate-limit headers.

Individual organizer accounts are not implemented yet. This MVP uses one shared organizer key rather than individual accounts.

## Setup

1. Configure the API:

   ```bash
   cd server
   npm install
   cp .env.example .env
   ```

   Set `MONGODB_URI` to your MongoDB Atlas connection string (or a local MongoDB instance), and replace `ORGANIZER_API_KEY` with a random secret at least 32 characters long. `TRUST_PROXY_HOPS` defaults to `0`; set it to `1` when deploying behind a single trusted reverse proxy so rate limits use the client IP forwarded by that proxy.

2. Start the API in one terminal:

   ```bash
   cd server
   npm run dev
   ```

3. Start the frontend in another terminal:

   ```bash
   cd client
   npm install
   npm run dev
   ```

Open the Vite URL and enter the organizer key. To test attendee check-in on a phone on the same network, open the app using this computer’s LAN IP address and share the event’s generated check-in URL. In production, build the client (`cd client && npm run build`) and server (`cd server && npm run build`), then start the server with `cd server && npm start`; Express serves the built frontend and API on the same origin.

## Notes

- This app enforces uniqueness by normalized first and last name within an event. Two different attendees with the same name will be treated as a duplicate.
- The previous browser-only prototype’s events remain in that browser’s local storage; they are not automatically imported into MongoDB.
- Keep the organizer key and MongoDB connection string private. The organizer key is held in memory by the frontend and is requested again after a page reload.
- Rate-limit counters are in memory per server process. If the API is scaled to multiple instances, configure a shared rate-limit store so requests share the same counters.