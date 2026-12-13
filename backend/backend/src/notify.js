const { query } = require("./db");
const { sendMail } = require("./mailer");

// Saves an alert for the user (and emails it).
async function notify(userId, type, message, { reservationId = null, cancellationId = null, email = true } = {}) {
  let status = "Queued";
  if (email) {
    const [user] = await query("SELECT email FROM users WHERE user_id = ?", [userId]);
    if (user) status = await sendMail(user.email, "ACAD Reserve: " + type, message);
  }
  await query(
    `INSERT INTO notifications (user_id, reservation_id, cancellation_id, notif_type, message, channel, delivery_status)
     VALUES (?, ?, ?, ?, ?, 'Email', ?)`,
    [userId, reservationId, cancellationId, type, message.slice(0, 255), status]
  );
}

module.exports = { notify };
