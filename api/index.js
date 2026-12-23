import { createApp } from '../src/backend/app.js';
import { connectDatabase } from '../src/backend/database.js';

const app = createApp({ serveFrontend: false, trustProxy: 1 });

export default async function handler(req, res) {
  try {
    await connectDatabase();
  } catch (error) {
    console.error('Database connection failed:', error.name);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ message: 'The database is temporarily unavailable.' }));
  }

  // Some routing paths preserve the original request URL; a rewritten function
  // URL carries the same endpoint in this reserved query parameter.
  const url = new URL(req.url, 'http://localhost');
  const endpoint = url.searchParams.get('__respawn_path');
  if (url.pathname === '/api/index' || url.pathname === '/api/index.js') {
    if (endpoint) url.pathname = '/api/' + endpoint.replace(/^\/+/, '');
  }
  url.searchParams.delete('__respawn_path');
  req.url = url.pathname + url.search;
  return app(req, res);
}

