const nodemailer = require("nodemailer");
const config = require("./config");

const transporter = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined
    })
  : null;

// Returns "Sent" or "Failed". Without SMTP settings the message is printed in the terminal.
async function sendMail(to, subject, text) {
  if (!transporter) {
    console.log(`\n[email to ${to}] ${subject}\n${text}\n`);
    return "Sent";
  }
  try {
    await transporter.sendMail({ from: config.smtp.from, to, subject, text });
    return "Sent";
  } catch (err) {
    console.error("Email failed:", err.message);
    return "Failed";
  }
}

module.exports = { sendMail };
