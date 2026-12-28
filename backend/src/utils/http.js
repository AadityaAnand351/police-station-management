const mongoose = require('mongoose');

class HttpError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (msg, details) => new HttpError(400, msg, 'BAD_REQUEST', details);
const forbidden = (msg = 'You do not have permission to perform this action') =>
  new HttpError(403, msg, 'FORBIDDEN');
const notFound = (msg = 'Resource not found') => new HttpError(404, msg, 'NOT_FOUND');

const isId = (v) => typeof v === 'string' && mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(v);
const toId = (v) => new mongoose.Types.ObjectId(String(v));

/** Read a query parameter as a plain string (rejects arrays/objects to prevent operator injection). */
const qs = (req, key) => {
  const v = req.query[key];
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v !== 'string') throw badRequest(`Invalid query parameter: ${key}`);
  return v.trim();
};

const qid = (req, key) => {
  const v = qs(req, key);
  if (v === undefined) return undefined;
  if (!isId(v)) throw badRequest(`Invalid identifier: ${key}`);
  return toId(v);
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { HttpError, badRequest, forbidden, notFound, isId, toId, qs, qid, escapeRegex };
