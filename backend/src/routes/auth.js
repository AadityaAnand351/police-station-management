const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { body } = require('express-validator');
const env = require('../config/env');
const { User } = require('../models');
const { signToken, authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { HttpError, badRequest } = require('../utils/http');
const { audit } = require('../utils/audit');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  skipSuccessfulRequests: true, // only failed sign-ins count towards the limit
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many sign-in attempts. Try again in 15 minutes.', code: 'RATE_LIMITED' } },
});

const POPULATE_ORG = [
  { path: 'policeStation', select: 'name code' },
  { path: 'subdivision', select: 'name code' },
  { path: 'district', select: 'name code' },
];

async function profileOf(userId) {
  const u = await User.findById(userId).populate(POPULATE_ORG);
  return u.toSafeJSON();
}

router.post(
  '/login',
  loginLimiter,
  validate([
    body('email').isString().trim().isEmail().withMessage('Enter a valid email address').normalizeEmail({ gmail_remove_dots: false }),
    body('password').isString().isLength({ min: 1, max: 128 }).withMessage('Password is required'),
  ]),
  async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email: String(email) }).select('+passwordHash +tokenVersion');
    const ok = user && user.isActive && (await user.checkPassword(String(password)));
    if (!ok) {
      await audit(req, 'LOGIN_FAILED', { summary: `Failed sign-in for ${String(email).slice(0, 80)}` });
      throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }
    user.lastLoginAt = new Date();
    await user.save();
    req.user = user;
    await audit(req, 'LOGIN', { entityType: 'User', entityId: user._id, summary: 'Signed in' });
    res.json({ token: signToken(user), user: await profileOf(user._id) });
  }
);

router.get('/me', authenticate, async (req, res) => {
  res.json({ user: await profileOf(req.user._id) });
});

// Logout revokes every token issued so far for this user (server-side invalidation).
router.post('/logout', authenticate, async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  await audit(req, 'LOGOUT', { entityType: 'User', entityId: req.user._id, summary: 'Signed out' });
  res.json({ ok: true });
});

router.post(
  '/change-password',
  authenticate,
  validate([
    body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
    body('newPassword')
      .isString()
      .isLength({ min: 8, max: 128 })
      .withMessage('New password must be at least 8 characters')
      .matches(/[A-Za-z]/)
      .withMessage('New password must contain a letter')
      .matches(/\d/)
      .withMessage('New password must contain a number'),
  ]),
  async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
    if (!(await user.checkPassword(req.body.currentPassword))) {
      throw badRequest('Current password is incorrect');
    }
    await user.setPassword(req.body.newPassword);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();
    await audit(req, 'PASSWORD_CHANGED', { entityType: 'User', entityId: user._id, summary: 'Password changed' });
    res.json({ token: signToken(user), user: await profileOf(user._id) });
  }
);

module.exports = router;
