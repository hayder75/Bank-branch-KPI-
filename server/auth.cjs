const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-change-me';
const TOKEN_TTL = '7d';

function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}
function verifyPassword(plain, hash) {
  return bcrypt.compareSync(plain, hash);
}
function issueToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: TOKEN_TTL });
}
function userFromToken(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return { id: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}

// Middleware: attach req.user or reject
function authRequired(req, res, next) {
  const u = userFromToken(req);
  if (!u) return res.status(401).json({ error: 'Not authenticated' });
  req.userId = u.id;
  next();
}

function roleRequired(...roles) {
  return (req, res, next) => {
    const u = userFromToken(req);
    if (!u) return res.status(401).json({ error: 'Not authenticated' });
    if (!roles.includes(u.role)) return res.status(403).json({ error: 'Not allowed for your role' });
    req.userId = u.id;
    next();
  };
}

module.exports = { hashPassword, verifyPassword, issueToken, authRequired, roleRequired };
