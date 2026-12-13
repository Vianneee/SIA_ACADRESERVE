const { query } = require("./db");
const { sendMailStrict } = require("./mailer");
const queue = require("./queue");
const logger = require("./logger");

// Saves an alert for the user and puts the email on the background queue, so the request
// that caused it answers immediately. The queue worker (below) sends it and records the result.
async function notify(userId, type, message, { reservationId = null, cancellationId = null, email = true } = {}) {
  const result = await query(
    `INSERT INTO notifications (user_id, reservation_id, cancellation_id, notif_type, message, channel, delivery_status)
     VALUES (?, ?, ?, ?, ?, 'Email', 'Queued')`,
    [userId, reservationId, cancellationId, type, message.slice(0, 255)]
  );
  if (email) {
    const [user] = await query("SELECT email FROM users WHERE user_id = ?", [userId]);
    if (user) queue.publish({ kind: "email", notificationId: result.insertId, to: user.email, subject: "ACAD Reserve: " + type, text: message });
  }
}

// What the queue does with each job. Throwing an error makes the queue retry, then dead-letter it.
async function handleJob(job) {
  if (job.kind !== "email") throw new Error("Unknown job kind: " + job.kind);
  if (job.forceFail) throw new Error("Simulated mail server failure (test job)");
  await sendMailStrict(job.to, job.subject, job.text);
  if (job.notificationId) await query("UPDATE notifications SET delivery_status = 'Sent' WHERE notification_id = ?", [job.notificationId]);
}

// Called when a job finally ends up in the dead letter queue: mark the alert as Failed.
async function markFailed(job) {
  if (job.notificationId) await query("UPDATE notifications SET delivery_status = 'Failed' WHERE notification_id = ?", [job.notificationId]).catch((e) => logger.error(e.message));
}

module.exports = { notify, handleJob, markFailed };
