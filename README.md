# BARMAN

**One clear view of your venue.**

BARMAN brings the essentials of venue management into one focused workspace: a dashboard, reservations, menus, events, floor plans, and a website studio.

## Get started

### Requirements

- Node.js 20.19+ or 22.12+
- npm
- Windows PowerShell (commands below use PowerShell syntax)

### 1. Set up the backend

Open a terminal in the project folder and run:

```powershell
cd .\server
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Open `server/.env`. Replace the `SESSION_SECRET` placeholder with a random value at least 32 characters long. Generate one with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Copy the result into `SESSION_SECRET`. Choose a private value for `SETUP_CODE`; you will need it when creating your account. The default database is local SQLite, so no database server is required.

Initialize the database and start the API:

```powershell
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Keep this terminal open. The API runs at `http://localhost:3000`.

### 2. Start the website

Open a second terminal in the project folder:

```powershell
cd .\client
npm ci
npm run dev
```

Open **http://localhost:5173** in your browser. Keep both terminals running while you use the app. Press `Ctrl+C` in either terminal to stop that server.

### 3. Create your account

Go to **http://localhost:5173/register** and enter the `SETUP_CODE` from `server/.env`. After registration, sign in at **http://localhost:5173/login**.

## Using BARMAN

After signing in, use the navigation on the left to move between the main areas:

- **Dashboard** — review the venue overview and activity.
- **Reservations** — review bookings and use the available search, filter, and status controls.
- **Floor plan** — view tables and their current status.
- **Menu** and **Events** — manage the venue's menu and event listings.
- **Website studio** — preview and adjust the public-facing venue page.
- **Settings** — view venue configuration.

Use the moon/sun button beside the BARMAN logo to switch between light and dark appearance. Your choice is saved in this browser. Select **View public website** in the sidebar to open the preview, or use **Sign out** to end your session.

## What’s included

- Venue dashboard and management screens
- Light and dark appearance modes
- Account registration and sign-in
- Express API with Prisma and a local SQLite database

**Current scope:** Account sessions use the backend. The management screens currently use local demo data and do not yet save changes through the API. The public website is a preview and does not accept reservations.

## Development journey

A brief timeline of the project, based on its Git history and database migrations:

- **October 29, 2026** — The first functional version and initial database schema were established.
- **November 16, 2026** — The project was cleaned up and reorganized.
- **November 23, 2026** — Sign-in and registration were connected to the backend; API capabilities and dashboard statistics were expanded.
- **December 8, 2026** — Backend work was consolidated and the database gained floor-plan tables.
- **December 9, 2026** — The venue interface received its visual refresh.
- **December 10, 2026** — A user-selectable light and dark appearance mode was added.

## Check that it’s running

- API: http://localhost:3000/api/health
- Database: http://localhost:3000/api/health/database
- Website: http://localhost:5173

## Quality checks

Run the backend tests:

```powershell
cd .\server
npm test
```

Run the frontend checks:

```powershell
cd .\client
npm run lint
npm run build
```

## Project map

```text
client/          React website and Vite development server
server/          Express API and Prisma database
server/prisma/   Database schema and migrations
```

Local environment settings, SQLite data, and session data are created on your machine and should not be committed. Keep `server/.env` private.

For API routes, authentication, and request details, see [server/API.md](./server/API.md).
