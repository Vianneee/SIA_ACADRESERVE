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
