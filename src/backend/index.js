import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { Notification } from './notification.js';
import { User } from './user.js';
import { Post } from './post.js';

const port = Number(process.env.PORT || 4000);
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || !process.env.MONGODB_URI) {
  throw new Error('Set MONGODB_URI and a JWT_SECRET of at least 32 characters in the root .env.');
}

await mongoose.connect(process.env.MONGODB_URI);
await Promise.all([User.init(), Post.init(), Notification.init()]);
createApp().listen(port, '127.0.0.1', () => console.log(`Respawn API listening on http://127.0.0.1:${port}`));
