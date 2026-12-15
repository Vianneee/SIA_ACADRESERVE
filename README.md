# ACAD Reserve

Room reservation and live availability system for the UEP ACAD building. Professors reserve classrooms,
see which rooms are free on a seat map, and check in when they arrive. Rooms that nobody checks in to are
released automatically. An administrator uploads each college's semester schedule so the weekly classes
are blocked in advance.

SIA101 (System Integration and Application) mini capstone, BSIT 3-E, University of Eastern Philippines.
Group: Arce, Calvo, Cosino, Orsolino and Vivs.

**Live demo:** https://acad-reserve.onrender.com
(Free hosting: the first visit after a quiet period can take about a minute to wake up.)

## What it does

- **Seat map** of the 3 floors (64 rooms). Colors show available, reserved, in use, occupied by a scheduled class, and restricted rooms (labs and lecture rooms held by a college). A date and time picker shows any other time.
- **Reservations** in 30-minute steps from 07:00 to 19:00. A professor can hold several reservations, but never two rooms at the same time.
- **Check-in:** the "On class" button opens 15 minutes before the start and the professor may be up to 5 minutes late. After that the room is released and appears free again.
- **Room QR codes** on every door. Scanning one opens a live page for that room (who has it, and what is next).
- **Semester schedules:** the admin uploads a CSV, Excel file or photo per college. Every class is reserved for every week of the semester, and a hand-made reservation that overlaps is cancelled with an email to its owner.
- **Roles:** Professor, Student (view only) and Administrator, with college-based room restrictions.
- **Notifications** by email (booking confirmations and cancellations) through a message queue.
- **Phone layout** for the seat map, the reserve form and the ticket.

## How it is built

```
Browser (plain HTML, CSS, JavaScript)
        |  HTTPS, JSON, login cookie (JWT)
        v
Node.js + Express  ---- rate limiting, masked logging
        |        \
        |         +-- Redis ........ cache (falls back to memory)
        |         +-- RabbitMQ ..... email queue with retries and a dead letter queue
        v
MySQL 8 / TiDB Cloud (13 tables, 23 foreign keys)
```

| Part | Technology |
|---|---|
| Frontend | HTML, CSS, JavaScript (no framework), `qrcode.js`, an Excel reader |
| Backend | Node.js 18+, Express, `mysql2`, `bcryptjs`, `jsonwebtoken`, `nodemailer`, `qrcode` |
| Database | MySQL 8 (XAMPP locally), TiDB Cloud online |
| Cache | Redis (Memurai on Windows), with a memory fallback |
| Queue | RabbitMQ with a dead letter exchange, with a memory fallback |
| Hosting | Render (website), TiDB Cloud (database), CloudAMQP (RabbitMQ), a cloud Redis, Brevo (email) |

Security: passwords are hashed with bcrypt, logins use JWT, every route checks the role (RBAC), and logs
mask emails, phone numbers, PINs and passwords.

## Folder layout

```
public/                      the website (served by the backend)
  index.html                 the whole app
  system.html                admin page: cache, queue and dead letter queue
  css/                       one stylesheet per screen (see css/README.md)
  js/                        plain scripts that share one scope; keep the order in index.html
    core.js                  layout scaling, welcome and login screens, navigation
    api.js                   talks to the backend (falls back to a demo mode in the browser)
    auth.js                  register (email PIN + password), log in, reset password
    state.js                 reservation data, helpers, check-in timing
    subjects.js              the subject list for the dropdown
    seatmap.js               seat map, reminders, room popup
    reservation.js           reserve form, ticket, cancel, check-in
    admin.js                 semester schedule upload and the admin screen
    schedule-views.js        "My schedule" and the admin room map
    schedule-sync.js         keeps weekly classes and reservations in sync
    room-qr.js, scan.js      room QR codes and the page a scan opens
    live-share.js            live updates, schedule sharing
    notices.js               notices
  vendor/                    third-party libraries
backend/
  src/
    server.js                starts everything
    routes/                  auth, rooms, slots, reservations, schedule, admin, system
    cache.js  queue.js  rateLimit.js  logger.js  mailer.js  notify.js  jobs.js  settings.js
  tools/                     create-admin.js, seed-demo.js
  tests/                     system.test.js (9 tests)
  .env.example               copy to .env
database/
  schema.sql                 the 13 tables
  seed.sql                   colleges, courses, 64 rooms, rules
  add-courses.sql            adds the university's courses to an older database
  ACAD_Reserve_ERD.drawio    entity relationship diagram
render.yaml                  Render deployment settings
```

## Run it on your computer

1. Install **Node 18+** and **MySQL 8** (XAMPP's MySQL works). Redis (Memurai) and RabbitMQ are optional: without them the site uses memory fallbacks.
2. Create the database. In phpMyAdmin or the MySQL console, import `database/schema.sql`, then `database/seed.sql`.
3. In the `backend` folder:
   ```
   npm install
   copy .env.example .env      (Mac/Linux: cp .env.example .env)
   ```
   Open `.env` and fill in the database settings (XAMPP default: user `root`, empty password) and a long random `JWT_SECRET`.
4. Add the demo accounts and a few classes: `npm run seed-demo`
5. Start it: `npm start`, then open http://localhost:3000

While `SMTP_HOST` is empty, PINs and emails are printed in the terminal instead of being sent.

### Faculty login address

Students only see the public room view (`/`, or `/#rooms`). Professors and admins sign in at `/prof-login` (for example `https://acad-reserve.onrender.com/prof-login`). No public page links to it, and it is marked `noindex`. When the site is opened as a plain file (offline demo), use `index.html#prof-login` instead.

### Demo accounts

All use the password `demo12345`.

| Email | Role |
|---|---|
| `admin@acad.edu` | Administrator |
| `prof.cruz@uep.edu.ph` | Professor, College of Science |
| `prof.reyes@uep.edu.ph` | Professor, College of Engineering |
| `prof.santos@uep.edu.ph` | Professor, College of Medicine |

To make your own admin: `npm run create-admin -- you@uep.edu.ph "Your Name" "a-long-password"`.

## Using it

**Professors:** log in, pick a floor, click a free room, choose the subject (type it or pick it from the
list), course, year, section letter, date and time, then save. Tap **On class** from 15 minutes before the
start. **My schedule** lists your classes and reservations; **?** explains the colors and the rules.

**Administrator:** open the admin screen, choose the college and semester dates (step 1), then upload the
schedule file (step 2). Columns:

```
professor_email, professor_name, subject, subject_code, course, year, section, room, day, time_in, time_out
```

`day` can be `Monday` or a pattern such as `MW`, `TTh`, `MWF`. Time can be `13:00` or `1:00PM`. An optional
`college` column overrides the college chosen in step 1. The **Sample CSV** button downloads an example.

**System page:** `/system.html` (administrator only) shows the cache and queue, the dead letter queue, and
has buttons to send a failing job, retry dead letters and clear the cache.

## Rules the server enforces

- 30-minute steps, 07:00 to 19:00; longest reservation and most active reservations are set by the admin in the `settings` table.
- No double booking of a room, and no scheduled-class overlap.
- A professor can't have two rooms at the same time.
- No booking that starts right after your own class in the same room.
- Restricted rooms only for professors of that college.
- Check-in window: from 15 minutes before the start until 5 minutes after (`check_in_grace_minutes`, `check_in_late_minutes`). A booking made inside the window gets 15 minutes from when it was booked.
- The admin's class schedule always comes first.

## Tests

```
cd backend
npm test
```

Nine checks (log masking, cache, queue retry, dead letter queue, rate limiting, admin-only routes). They
run without a database. `npm run bench` measures request times with and without the cache.

## Deploying it online

`render.yaml` describes the website. In the Render dashboard set the environment values: `DB_HOST`,
`DB_USER`, `DB_PASSWORD`, `PUBLIC_URL`, `REDIS_URL`, `RABBITMQ_URL` and the `SMTP_*` settings (Render blocks
the usual mail ports, so use port 2525). `DB_SSL` is `true` and `DB_PORT` is `4000` for TiDB Cloud. Import
`schema.sql` and `seed.sql` into the cloud database once. Pushing to GitHub redeploys the site. Use an
uptime monitor on `/api/health` to keep the free service awake.

## Never commit

`.env` files (database password, JWT secret, email password), `node_modules/` and `logs/`. They are already in `.gitignore`.