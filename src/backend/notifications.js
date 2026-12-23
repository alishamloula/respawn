import express from 'express';
import mongoose from 'mongoose';
import { requireAuth } from './auth.js';
import { Notification } from './notification.js';

export const notificationsRouter = express.Router();
notificationsRouter.use(requireAuth);

function serialize(notification) {
  const { sender, post } = notification;
  return {
    id: notification.id, type: notification.type, read: notification.read, createdAt: notification.createdAt,
    sender: sender ? { id: sender.id, name: sender.name, username: sender.username, avatar: sender.avatar } : null,
    post: post ? { id: post.id, gameTitle: post.gameTitle } : null
  };
}

notificationsRouter.get('/unread-count', async (req, res) => {
  const count = await Notification.countDocuments({ recipient: req.user._id, read: false });
  res.json({ count });
});

notificationsRouter.get('/', async (req, res) => {
  const limit = 20;
  const filter = { recipient: req.user._id };
  const cursor = req.query.before;
  if (cursor !== undefined) {
    if (typeof cursor !== 'string' || !mongoose.isObjectIdOrHexString(cursor)) return res.status(400).json({ message: 'Invalid notification cursor.' });
    const previous = await Notification.findOne({ _id: cursor, recipient: req.user._id }).select('createdAt');
    if (!previous) return res.status(400).json({ message: 'Invalid notification cursor.' });
    filter.$or = [
      { createdAt: { $lt: previous.createdAt } },
      { createdAt: previous.createdAt, _id: { $lt: previous._id } }
    ];
  }
  const notifications = await Notification.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1)
    .populate('sender', 'name username avatar').populate('post', 'gameTitle');
  const page = notifications.slice(0, limit);
  res.json({ notifications: page.map(serialize), nextCursor: notifications.length > limit ? page.at(-1).id : null });
});

notificationsRouter.patch('/read-all', async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, read: false }, { $set: { read: true } });
  res.json({ count: 0 });
});

notificationsRouter.patch('/:id/read', async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).json({ message: 'Notification not found.' });
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { $set: { read: true } }, { returnDocument: 'after' }
  );
  if (!notification) return res.status(404).json({ message: 'Notification not found.' });
  res.json({ id: notification.id, read: true });
});

