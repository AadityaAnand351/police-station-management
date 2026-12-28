const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pcims_demo',
  USE_EMBEDDED_DB: String(process.env.USE_EMBEDDED_DB || 'false').toLowerCase() === 'true',
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '8h',
  CORS_ORIGIN: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  AUTH_RATE_LIMIT_MAX: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '20', 10),
  UPLOAD_DIR: path.resolve(__dirname, '..', '..', process.env.UPLOAD_DIR || 'uploads'),
  MAX_UPLOAD_MB: parseInt(process.env.MAX_UPLOAD_MB || '10', 10),
  STALE_DAYS: parseInt(process.env.STALE_DAYS || '15', 10),
};

if (!env.JWT_SECRET) {
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  // Development fallback only. Set JWT_SECRET in .env for anything beyond a local demo.
  env.JWT_SECRET = 'dev-only-insecure-secret-change-me';
  console.warn('[warn] JWT_SECRET not set - using an insecure development secret.');
}

module.exports = env;
