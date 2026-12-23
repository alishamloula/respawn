import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { User, publicUser } from './user.js';
import { randomBytes, createHash } from 'node:crypto';
import { mailConfigured, sendPasswordReset } from './mail.js';

export const authRouter = express.Router();
const cookieName = 'respawn_session';
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production' || process.env.VERCEL === '1', sameSite: 'lax', path: '/' };

function startSession(res, user, status = 200) {
  const token = jwt.sign({ sub: user.id, version: user.sessionVersion ?? 0 }, process.env.JWT_SECRET, { expiresIn: '7d', algorithm: 'HS256' });
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });
  res.status(status).json({ user: publicUser(user) });
}

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies[cookieName];
    if (!token) return res.status(401).json({ message: 'Please log in.' });
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = await User.findById(payload.sub);
    if (!req.user || (payload.version ?? 0) !== (req.user.sessionVersion ?? 0)) return res.status(401).json({ message: 'Please log in.' });
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return res.status(401).json({ message: 'Your session has expired.' });
    next(error);
  }
}

const validPassword = password => typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72;
const tokenHash = token => createHash('sha256').update(token).digest('hex');

const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many attempts. Try again later.' } });

authRouter.post('/register', limit, async (req, res, next) => {
  const { username, email, name, password } = req.body ?? {};
  if (typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,20}$/.test(username)
      || typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || typeof name !== 'string' || !name.trim() || name.trim().length > 60
      || !validPassword(password)) {
    return res.status(400).json({ message: 'Enter a valid name, email, username (3–20 letters, numbers or underscores) and password (at least 8 characters, at most 72 bytes).' });
  }
  try {
    const user = await User.create({ username, email, name, passwordHash: await bcrypt.hash(password, 12) });
    startSession(res, user, 201);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That email or username is already taken.' });
    next(error);
  }
});

authRouter.post('/login', limit, async (req, res) => {
  const { identity, password } = req.body ?? {};
  if (typeof identity !== 'string' || typeof password !== 'string' || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ message: 'Enter your email or username and password.' });
  }
  const normalized = identity.trim().toLowerCase();
  const user = await User.findOne({ $or: [{ username: normalized }, { email: normalized }] }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: 'Incorrect email, username or password.' });
  }
  startSession(res, user);
});

authRouter.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
authRouter.post('/logout', (req, res) => {
  res.clearCookie(cookieName, cookieOptions);
  res.status(204).end();
});

const resetLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false,
  message: { message: 'Too many password reset attempts. Try again later.' }
});

authRouter.post('/forgot-password', resetLimit, async (req, res) => {
  const email = req.body?.email;
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: 'Enter a valid email address.' });
  }
  if (!mailConfigured()) return res.status(503).json({ message: 'Password recovery is temporarily unavailable.' });

  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (user) {
    const token = randomBytes(32).toString('hex');
    const hash = tokenHash(token);
    await User.updateOne({ _id: user._id }, { $set: {
      resetTokenHash: hash, resetTokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000)
    } });
    try {
      const url = new URL('/reset-password', process.env.APP_URL || 'http://localhost:5173');
      url.searchParams.set('token', token);
      await sendPasswordReset(user.email, url.toString());
    } catch (error) {
      await User.updateOne({ _id: user._id, resetTokenHash: hash }, { $unset: { resetTokenHash: '', resetTokenExpiresAt: '' } });
      console.error('Password reset email delivery failed:', error.code || error.name);
    }
  }
  res.json({ message: 'If an account exists for that email, password reset instructions will be sent.' });
});

authRouter.post('/reset-password', resetLimit, async (req, res) => {
  const { token, password } = req.body ?? {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !validPassword(password)) {
    return res.status(400).json({ message: 'Enter a valid reset link and a password of at least 8 characters.' });
  }
  const filter = { resetTokenHash: tokenHash(token), resetTokenExpiresAt: { $gt: new Date() } };
  const user = await User.findOneAndUpdate(filter, {
    $set: { passwordHash: await bcrypt.hash(password, 12) },
    $unset: { resetTokenHash: '', resetTokenExpiresAt: '' },
    $inc: { sessionVersion: 1 }
  });
  if (!user) return res.status(400).json({ message: 'This password reset link is invalid or expired.' });
  res.clearCookie(cookieName, cookieOptions);
  res.json({ message: 'Your password has been reset. Sign in with your new password.' });
});

