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

// Run several statements as one all-or-nothing unit.
async function transaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function dbNow() {
  const [row] = await query(
    "SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS d, DATE_FORMAT(NOW(), '%H:%i') AS t, NOW() AS full"
  );
  return { date: row.d, time: row.t };
}

module.exports = { pool, query, transaction, dbNow };
