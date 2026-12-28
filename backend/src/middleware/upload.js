const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { badRequest } = require('../utils/http');

fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });

// Allow-list of document types (extension AND MIME type must both match).
const ALLOWED = {
  '.pdf': ['application/pdf'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
  '.txt': ['text/plain'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, env.UPLOAD_DIR),
  // Stored under a random name; the original name is kept only as metadata.
  filename: (req, file, cb) =>
    cb(null, `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
});

const upload = multer({
  storage,
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1, fields: 20 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimes = ALLOWED[ext];
    if (!mimes || !mimes.includes(file.mimetype)) {
      return cb(badRequest('File type not permitted. Allowed: PDF, JPG, PNG, TXT, DOC, DOCX'));
    }
    cb(null, true);
  },
});

/** Single optional file in field "document", with multer errors mapped to 400s. */
const singleDocument = (req, res, next) =>
  upload.single('document')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE' ? `File exceeds the ${env.MAX_UPLOAD_MB} MB limit` : err.message;
      return next(badRequest(msg));
    }
    next(err);
  });

const sanitizeFilename = (name) => path.basename(name).replace(/[^\w.\- ()]/g, '_').slice(0, 150);

module.exports = { singleDocument, sanitizeFilename };
