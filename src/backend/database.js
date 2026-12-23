import mongoose from 'mongoose';
import { Notification } from './notification.js';
import { User } from './user.js';
import { Post } from './post.js';

let connection;

export function connectDatabase() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || !process.env.MONGODB_URI) {
    return Promise.reject(new Error('MONGODB_URI and a JWT_SECRET of at least 32 characters are required.'));
  }
  if (!connection) {
    connection = mongoose.connect(process.env.MONGODB_URI, { maxPoolSize: 10, serverSelectionTimeoutMS: 10000, ...(process.env.MONGODB_DB_NAME ? { dbName: process.env.MONGODB_DB_NAME } : {}) })
      .then(() => Promise.all([User.init(), Post.init(), Notification.init()]))
      .catch(error => { connection = undefined; throw error; });
  }
  return connection;
}

