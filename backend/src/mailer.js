const nodemailer = require("nodemailer");
const config = require("./config");
const logger = require("./logger");

const transporter = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined
    })
  : null;

// Sends one email and THROWS if it fails (the queue uses this so it can retry and dead-letter).
async function sendMailStrict(to, subject, text) {
  if (!transporter) {
    // No SMTP settings: print it in the terminal (the address is masked in the log, the text is shown for development).
    console.log(`\n[email to ${logger.maskEmail(to)}] ${subject}\n${text}\n`);
    return "Sent";
  }
  await transporter.sendMail({ from: config.smtp.from, to, subject, text });
  return "Sent";
}

// Returns "Sent" or "Failed" (never throws). Used for PIN emails, where the user waits for the answer.
async function sendMail(to, subject, text) {
  try {
    return await sendMailStrict(to, subject, text);
  } catch (err) {
    logger.error("Email failed: " + err.message);
    return "Failed";
  }
}

module.exports = { sendMail, sendMailStrict };
