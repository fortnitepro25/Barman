# BARMAN API

The API is served under `/api` (default origin `http://localhost:3000`). Requests and responses use JSON. Authenticated endpoints use the `barman.sid` HTTP-only session cookie; clients on another origin must send credentials and the origin must be listed in `CLIENT_URL`.

## Health

| Method | Path | Auth | Result |
| --- | --- | --- | --- |
| GET | `/health` | No | API status |
| GET | `/health/database` | No | Database connectivity status |

## Authentication

| Method | Path | Result |
| --- | --- | --- |
| POST | `/auth/register` | Creates a venue owner and venue, then starts a session (201) |
| POST | `/auth/login` | Starts a session (200) |
| GET | `/auth/me` | Returns the current user and venue |
| POST | `/auth/logout` | Destroys the session |

Registration requires `SETUP_CODE` to be configured and included in the request. Example:

```json
{
  "name": "Alex",
  "email": "alex@example.com",
  "password": "at-least-8-characters",
  "barName": "The Example",
  "setupCode": "your-private-setup-code"
}
```

Login accepts `email` and `password`. Successful authentication responses contain `{ "user": { "id", "name", "email" }, "bar": { ... } }`. Password hashes are never returned.

## Public venue

| Method | Path | Auth | Result |
| --- | --- | --- | --- |
| GET | `/public/:slug` | No | Venue details, available menu items, and future published events |
| POST | `/public/:slug/reservations` | No | Creates a reservation request (201) |

Reservation fields: `customerName`, `customerEmail`, `reservationAt` (future ISO date), `guestCount` (1-20), and optional `notes`.

## Venue management

All routes below require a logged-in session and only expose or modify data belonging to that session's venue.

| Resource | Methods and paths |
| --- | --- |
| Reservations | `GET /reservations`, `POST /reservations`, `PATCH /reservations/:id` |
| Menu | `GET /menu`, `POST /menu`, `PATCH /menu/:id`, `DELETE /menu/:id` |
| Events | `GET /events`, `POST /events`, `PATCH /events/:id`, `DELETE /events/:id` |
| Venue settings | `GET /bar`, `PATCH /bar` |
| Floor plan | `GET /floor-plan`, `POST /floor-plan`, `PATCH /floor-plan/:id`, `DELETE /floor-plan/:id` |

Request fields:

- Reservation creation uses the public reservation fields. `PATCH` accepts `status`: `PENDING`, `CONFIRMED`, `COMPLETED`, or `CANCELLED`.
- Menu creation accepts `name`, `priceCents` (non-negative integer), and optional `description` and `category`; `PATCH` also accepts `available`.
- Event creation accepts `title`, `startsAt`, and optional `description`, `imageUrl` (HTTP or HTTPS), and `published`.
- Venue settings accept `name`, `slug`, `description`, `address`, `accentColor`, `backgroundColor`, and `logoUrl` (HTTP or HTTPS). Colors use six-digit hex notation.
- Floor-plan creation accepts `name`, `seats` (1-30), and optional `status`: `AVAILABLE`, `RESERVED`, or `OCCUPIED`.

Collection responses use `{ "reservations": [...] }`, `{ "menuItems": [...] }`, `{ "events": [...] }`, or `{ "tables": [...] }`. Create and update responses wrap the affected item in its resource key.

## Errors and persistence

Errors use `{ "error": "..." }`. Common status codes are 400 for invalid input, 401 for missing/invalid sessions, 403 for an invalid setup code, 404 for missing resources, 409 for duplicate values, and 413 for oversized request bodies. Unknown `/api` routes return JSON 404 responses.

SQLite is the default database. Run `npx prisma migrate deploy` from `server/` after configuring `DATABASE_URL`; session data is persisted separately at `SESSION_DB`. The integration tests create and clean uniquely named temporary database files.
