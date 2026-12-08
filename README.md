# BARMAN

BARMAN is a bar website and venue-management project. The repository contains a React/Vite client and an Express/Prisma server.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Project structure

- `client/` - React + Vite frontend
- `server/` - Express API
- `server/prisma/` - Prisma schema and database migrations

## Setup

### 1. Configure the server

Open a terminal in `server/` and install dependencies:

```bash
npm ci
```

Copy `.env.example` to `.env`. Set `SESSION_SECRET` to a long, random value and choose a private `SETUP_CODE`; registration requires that code. Do not commit `.env`.

Generate Prisma Client, apply the checked-in migration, and start the API:

```bash
npx prisma generate
npx prisma migrate deploy
npm run dev
```

The API runs at `http://localhost:3000`. Health checks:

- `http://localhost:3000/api/health`
- `http://localhost:3000/api/health/database`

### 2. Start the frontend

Open a second terminal in `client/`:

```bash
npm ci
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The Vite development server proxies `/api` requests to `http://localhost:3000`.

## Current status

The backend provides authentication, public venue, reservation, menu, event, and venue settings endpoints. The management interface currently uses local demo state and is not yet connected to those endpoints. The public page is a preview and does not submit reservations.

The local SQLite database is intentionally not included. It is created from the checked-in Prisma migration.
