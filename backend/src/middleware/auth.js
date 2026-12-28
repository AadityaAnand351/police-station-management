const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User } = require('../models');
const { READ_ONLY_ROLES } = require('../models/constants');
const { HttpError, forbidden } = require('../utils/http');
const { audit } = require('../utils/audit');

function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, tv: user.tokenVersion || 0 },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

/** Verifies the bearer token and loads the current user. */
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new HttpError(401, 'Authentication required', 'NO_TOKEN'));
  }

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new HttpError(401, 'Your session has expired. Please sign in again.', 'TOKEN_EXPIRED'));
    }
    return next(new HttpError(401, 'Invalid authentication token', 'INVALID_TOKEN'));
  }

  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || !user.isActive) {
    return next(new HttpError(401, 'Account not found or disabled', 'INVALID_TOKEN'));
  }
  if ((user.tokenVersion || 0) !== payload.tv) {
    return next(new HttpError(401, 'Session has ended. Please sign in again.', 'TOKEN_REVOKED'));
  }
  if (user.role !== payload.role) {
    return next(new HttpError(401, 'Role has changed. Please sign in again.', 'TOKEN_REVOKED'));
  }

  req.user = user;
  next();
}

/** Restricts a route to the listed roles. */
const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      audit(req, 'ACCESS_DENIED', {
        summary: `Role ${req.user && req.user.role} denied ${req.method} ${req.originalUrl}`,
      });
      return next(forbidden());
    }
    next();
  };

/**
 * ACP and DCP are supervisory read-only roles. This guard is applied globally to every
 * authenticated API so that no write route can be reached by them, regardless of route config.
 */
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];
const READ_ONLY_EXEMPT = ['/api/auth/logout', '/api/auth/change-password'];
function enforceReadOnly(req, res, next) {
  if (
    req.user &&
    READ_ONLY_ROLES.includes(req.user.role) &&
    !SAFE_METHODS.includes(req.method) &&
    !READ_ONLY_EXEMPT.includes(req.originalUrl.split('?')[0])
  ) {
    audit(req, 'ACCESS_DENIED', {
      summary: `Read-only role ${req.user.role} attempted ${req.method} ${req.originalUrl}`,
    });
    return next(forbidden(`${req.user.role} accounts have read-only access`));
  }
  next();
}

module.exports = { signToken, authenticate, requireRole, enforceReadOnly };
