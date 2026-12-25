# QR Events

An event check-in app, built in small steps.

## Current milestone: event management

The React frontend currently lets an organizer:

- Create events with a name, date, optional location, and description.
- View and select multiple events, including multiple open events.
- Edit event details, close or reopen an event, and delete events with confirmation.
- Keep event data in the current browser using `localStorage`.

This is a frontend prototype. Event data is not yet synced to a server or shared across browsers. Attendee check-in, QR codes, dashboards, and CSV export are not implemented yet.

## Run the frontend

```bash
cd client
npm install
npm run dev
```