const mysql = require("mysql2/promise");
const config = require("./config");

const pool = mysql.createPool({
  ...config.db,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true,          // DATE and TIME come back as text: "2026-12-07", "08:30:00"
  charset: "utf8mb4"
});

// Every connection uses Philippine time, so NOW() matches the clock in the classroom.
pool.pool.on("connection", (conn) => conn.query(`SET time_zone = '${config.tzOffset}'`));

async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

// Two people saving at the same moment can make the database stop one of them ("deadlock" in MySQL,
// "write conflict" in TiDB). That is safe: nothing was saved, so we simply run the unit again.
const RETRY_CODES = new Set([1213, 1205, 9007, 8022, 8028]);
function canRetry(err) {
  return RETRY_CODES.has(err.errno) || /deadlock|write conflict/i.test(err.message || "");
}

// Run several statements as one all-or-nothing unit (atomic: either every statement is saved, or none).
async function transaction(work) {
  for (let attempt = 1; ; attempt++) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await work(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback().catch(() => {});
      if (attempt < 5 && canRetry(err)) {
        await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * attempt));
        continue;
      }
      throw err;
    } finally {
      conn.release();
    }
  }
}

async function dbNow() {
  const [row] = await query(
    "SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS d, DATE_FORMAT(NOW(), '%H:%i') AS t, NOW() AS full"
  );
  return { date: row.d, time: row.t };
}

module.exports = { pool, query, transaction, dbNow };
