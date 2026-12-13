// Creates (or resets) the first administrator.  Usage:  node tools/create-admin.js you@uep.edu.ph "Full Name" "password-at-least-8"
const bcrypt = require("bcryptjs");
const { query, pool } = require("../src/db");

(async () => {
  const [email, name, password] = process.argv.slice(2);
  if (!email || !name || !password || password.length < 8) {
    console.log('Usage: node tools/create-admin.js email "Full Name" "password (8+ characters)"');
    process.exit(1);
  }
  const [role] = await query("SELECT role_id FROM roles WHERE role_name = 'Administrator'");
  const hash = await bcrypt.hash(password, 10);
  await query(
    `INSERT INTO users (role_id, full_name, email, password_hash, is_verified) VALUES (?, ?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE role_id = VALUES(role_id), password_hash = VALUES(password_hash), is_verified = 1`,
    [role.role_id, name, email.toLowerCase(), hash]
  );
  console.log("Administrator ready:", email);
  await pool.end();
})().catch((err) => { console.error(err.message); process.exit(1); });
