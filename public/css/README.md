# ACAD Reserve stylesheets

The styles are split by screen. `index.html` loads them in this order (base, welcome, auth, topbar, seatmap, reserve, dialogs, admin, schedule, roompage, phone) (the order matters, later files can
override earlier ones):

| File | What it styles |
|------|----------------|
| base.css | Colors, reset, the 1440x900 stage, screen switching, buttons, logo |
| welcome.css | Welcome screen (first page) |
| auth.css | Log in, register, PIN and set-password screens |
| topbar.css | Top bar: crumbs, QR and help buttons, profile, log out |
| seatmap.css | Seat map: floor tabs, legend, circular map, rooms, stairs, popup, status panel |
| reserve.css | Reserve screen and the confirmation ticket |
| dialogs.css | Cancel dialog, help panel, QR scan panel, toast |
| admin.css | Administrator screen |
| schedule.css | My schedule screen and class list items |
| roompage.css | Room page opened by the door QR code, QR cards |
| phone.css | Every rule for phones and small screens (820 px wide or less) |
| fluid.css | Fluid width on wide windows: centres each screen and stretches the top bar, admin and schedule pages |
