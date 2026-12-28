const { validationResult } = require('express-validator');
const { badRequest } = require('../utils/http');

/** Runs express-validator chains and responds 400 with field errors on failure. */
const validate = (chains) => [
  ...chains,
  (req, res, next) => {
    const result = validationResult(req);
    if (!result.isEmpty()) {
      const errors = result.array().map((e) => ({ field: e.path, message: e.msg }));
      return next(badRequest(errors[0].message, errors));
    }
    next();
  },
];

/** Rejects request bodies containing Mongo operator keys ($...) or dotted keys. */
function rejectOperatorKeys(req, res, next) {
  const bad = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 6) return false;
    return Object.keys(obj).some(
      (k) => k.startsWith('$') || k.includes('.') || bad(obj[k], depth + 1)
    );
  };
  if (bad(req.body)) return next(badRequest('Request contains invalid keys'));
  next();
}

module.exports = { validate, rejectOperatorKeys };
