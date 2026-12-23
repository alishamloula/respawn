import express from 'express';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { authRouter } from './auth.js';
import { postsRouter } from './posts.js';
import { usersRouter } from './users.js';
import { notificationsRouter } from './notifications.js';

export function createApp({ serveFrontend = true, trustProxy = false } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api', (_req, res) => res.status(404).json({ message: 'Route not found.' }));

  if (serveFrontend) {
    const dist = fileURLToPath(new URL('../../dist/', import.meta.url));
    app.use(express.static(dist));
    app.get('/{*page}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use((error, _req, res, _next) => {
    if (error.status === 400) return res.status(400).json({ message: 'Invalid request.' });
    if (error.status === 413) return res.status(413).json({ message: 'Request is too large.' });
    console.error(error);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  });
  return app;
}

