const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const env = require('./config/env');
const { authenticate, enforceReadOnly } = require('./middleware/auth');
const { rejectOperatorKeys } = require('./middleware/validate');
const { notFoundHandler, errorHandler } = require('./middleware/error');
const { CASE_CATEGORIES, CASE_STATUSES, CASE_PRIORITIES, IO_ALLOWED_STATUSES } = require('./models/constants');
const { STATUS_LABELS } = require('./utils/labels');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || env.CORS_ORIGIN.includes(origin)) return cb(null, true);
        cb(null, false);
      },
      exposedHeaders: ['Content-Disposition'],
    })
  );
  app.use(express.json({ limit: '200kb' }));
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  if (env.NODE_ENV !== 'test') app.use(morgan('dev'));
  app.use(rejectOperatorKeys);

  app.get('/api/health', (req, res) => res.json({ ok: true, environment: 'demonstration' }));

  // Public: sign-in only. There is no public registration endpoint.
  app.use('/api/auth', require('./routes/auth'));

  // Everything below requires a valid token; ACP/DCP are blocked from all writes here.
  app.use('/api', authenticate, enforceReadOnly);
  app.get('/api/meta', (req, res) =>
    res.json({
      categories: CASE_CATEGORIES,
      statuses: CASE_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
      priorities: CASE_PRIORITIES,
      ioAllowedStatuses: IO_ALLOWED_STATUSES,
      staleDays: env.STALE_DAYS,
    })
  );
  app.use('/api/dashboard', require('./routes/dashboard'));
  app.use('/api/cases', require('./routes/cases'));
  app.use('/api/analytics', require('./routes/analytics'));
  app.use('/api/org', require('./routes/org'));
  app.use('/api/work', require('./routes/work'));

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
