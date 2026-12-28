const fs = require('fs');
const { HttpError } = require('../utils/http');

function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: 'Endpoint not found', code: 'NOT_FOUND' } });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Remove an uploaded file if the request failed after multer stored it.
  if (req.file && req.file.path && !req.fileKept) fs.unlink(req.file.path, () => {});

  if (err instanceof HttpError) {
    return res
      .status(err.status)
      .json({ error: { message: err.message, code: err.code, details: err.details } });
  }
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return res.status(400).json({ error: { message: details[0]?.message || 'Validation failed', code: 'VALIDATION', details } });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: { message: 'Invalid identifier', code: 'BAD_REQUEST' } });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Malformed JSON body', code: 'BAD_REQUEST' } });
  }
  console.error('[error]', err);
  res.status(500).json({ error: { message: 'Internal server error', code: 'SERVER_ERROR' } });
}

module.exports = { notFoundHandler, errorHandler };
