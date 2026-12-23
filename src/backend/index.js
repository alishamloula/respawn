import 'dotenv/config';
import { createApp } from './app.js';
import { connectDatabase } from './database.js';

const port = Number(process.env.PORT || 4000);
await connectDatabase();
createApp().listen(port, '127.0.0.1', () => console.log(`Respawn API listening on http://127.0.0.1:${port}`));
