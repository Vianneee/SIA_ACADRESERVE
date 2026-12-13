# ACAD Reserve

Room reservation prototype for the UEP ACAD building (SIA101 mini capstone).

## Folder layout

```
public/                  everything the browser loads (the frontend)
  index.html
  css/style.css
  vendor/                third-party libraries (QR code, Excel reader)
  js/                    our code, loaded in this order by index.html
    core.js             layout scaling, welcome and login screens, navigation
    auth.js             register (email + one-time PIN + password), log in, reset password
    state.js            reservation data, helpers, course rooms
    seatmap.js          profile, seat map, reminders, room popup, live timer
    reservation.js      reserve form (with auto-fill), confirmation, cancel, check-in
    admin.js            semester schedule upload and the admin screen
    schedule-views.js   "My schedule" and the admin room map
    schedule-sync.js    keeps weekly classes and reservations in sync
    room-qr.js          room QR codes and the page a scan opens
    live-share.js       live updates between tabs, schedule sharing
    notices.js          notices and "admin schedule comes first"
```

The files are plain scripts that share one global scope, so keep the order in
`index.html`. Later batches can turn them into ES modules.

## Run it

```
cd public
python3 -m http.server 8000
```

Open http://localhost:8000. Admin email: `admin@acad.edu`.
Open `http://localhost:8000/?room=205` to see a room's QR page.
