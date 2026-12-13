# ACAD Reserve backend (Node.js + Express + MySQL 8)

## Run it
1. Install Node 18+ and MySQL 8 (or XAMPP's MySQL).
2. Import `database/schema.sql`, then `database/seed.sql`.
3. In this folder: `npm install`, copy `.env.example` to `.env` and fill it in.
4. Create the first admin: `npm run create-admin -- you@uep.edu.ph "Your Name" "a-long-password"`
5. `npm start`, then open http://localhost:3000 (the server also serves the `public/` website).

While `SMTP_HOST` is empty, PINs are printed in the terminal instead of emailed.

## Endpoints
| | |
|---|---|
| POST /api/auth/register, verify-pin, set-password, login, forgot, logout | GET /api/auth/me |
| GET /api/rooms, /api/rooms/status?date=&time=, /api/rooms/:id/day, /api/rooms/:id/qr.svg | PUT /api/rooms/:id (admin) |
| POST /api/reservations, GET /api/reservations/mine, POST /:id/check-in, POST /:id/cancel (also ends a running class early) | |
| POST /api/schedule/upload, POST /api/schedule, GET /api/schedule, DELETE /:id, POST /:id/cancel, POST /:id/check-in | |
| GET /api/lookups, GET /api/notifications, PUT /api/settings (rules), POST /api/semesters, GET /api/users, GET /api/reports/usage | |

Rules enforced on the server: 30-minute steps, 07:00-19:00, longest reservation and most active reservations
(both set by the admin in the `settings` table), no double booking (the room row is locked while checking),
room restrictions with AND (college, courses and subjects must all match), no booking that starts right
after your own class in the same room, and the 15-minute no-show release (`src/jobs.js`).

## Cache, queue, logging and rate limiting

| Part | What it does | If it is not running |
|---|---|---|
| Redis (Memurai on Windows) | Caches `/api/rooms`, `/api/rooms/status` and `/api/slots` (10 to 60 seconds). Any change clears the cache. The `X-Cache: HIT/MISS` response header shows which one happened. | A memory cache is used. |
| RabbitMQ | Emails (booking confirmations) go on the queue `acad.notifications`. A failing job is retried 3 times, then rejected and routed by the dead-letter exchange `acad.dlx` to the queue `acad.notifications.dlq`. | A memory queue with the same retry and dead-letter rules is used. |
| Logging | `logs/app.log` and `logs/error.log`. Emails, phone numbers, PINs and passwords are masked. | n/a |
| Rate limiting | `RATE_LIMIT_MAX` requests per minute per visitor (default 200); login 20 per minute. Over the limit gives HTTP 429. | n/a |

Admin page: `http://localhost:3000/system.html` (log in as the administrator first). It shows the cache and queue state and the dead letter queue, with buttons to send a job that fails, retry dead letters and clear the cache.

Tests: `npm test` runs 9 checks (masking, cache, queue, DLQ, rate limit, admin-only access) without needing a database.
