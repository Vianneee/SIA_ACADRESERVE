const jwt = require("jsonwebtoken");
const config = require("./config");
const { query } = require("./db");
const { HttpError } = require("./util");

const COOKIE = "acad_session";

function issueSession(res, user) {
  const token = jwt.sign({ id: user.user_id }, config.jwtSecret, { expiresIn: "7d" });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "lax", maxAge: 7 * 24 * 3600 * 1000 });
}

function clearSession(res) {
  res.clearCookie(COOKIE);
}

// Fills req.user when the cookie is valid. Does not block anyone.
async function loadUser(req, res, next) {
  try {
    const token = req.cookies && req.cookies[COOKIE];
    if (token) {
      const { id } = jwt.verify(token, config.jwtSecret);
      const [user] = await query(
        `SELECT u.user_id, u.full_name, u.email, u.college_id, c.college_code, r.role_name AS role
           FROM users u JOIN roles r ON r.role_id = u.role_id
           LEFT JOIN colleges c ON c.college_id = u.college_id
          WHERE u.user_id = ? AND u.is_active = 1 AND u.is_verified = 1`,
        [id]
      );
      if (user) req.user = user;
    }
  } catch (err) {
    // bad or expired cookie: treat as signed out
  }
  next();
}

function requireLogin(req, res, next) {
  if (!req.user) return next(new HttpError(401, "Please log in."));
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new HttpError(401, "Please log in."));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, "You are not allowed to do that."));
    next();
  };
}

module.exports = { issueSession, clearSession, loadUser, requireLogin, requireRole };
