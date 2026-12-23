import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { imageType } from './images.js';
import { searchPattern } from './search.js';
import { notify } from './notification.js';
import { User, publicUser } from './user.js';
import { requireAuth } from './auth.js';

export const usersRouter = express.Router();
usersRouter.use(requireAuth);
usersRouter.param('id', (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return res.status(404).json({ message: 'Player not found.' });
  next();
});

function player(user, viewer) {
  return {
    id: user.id, name: user.name, username: user.username, avatar: user.avatar, bio: user.bio,
    platforms: user.platforms, favouriteGames: user.favouriteGames,
    followerCount: user.followers.length, following: user.followers.some(id => id.equals(viewer))
  };
}

usersRouter.get('/', async (req, res) => {
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) return res.status(400).json({ message: 'Invalid page.' });
  const { q } = req.query;
  if (q !== undefined && (typeof q !== 'string' || q.length > 120)) return res.status(400).json({ message: 'Invalid search query.' });
  const filter = { _id: { $ne: req.user._id } };
  const query = searchPattern(q ?? '');
  if (query) filter.$or = [{ username: query }, { name: query }];
  const users = await User.find(filter).sort({ username: 1, _id: 1 }).skip((page - 1) * 20).limit(21);
  res.json({ users: users.slice(0, 20).map(user => player(user, req.user._id)), hasMore: users.length > 20 });
});

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 6, fieldSize: 8 * 1024 }
});

function parseList(value, maxItems, maxLength) {
  if (typeof value !== 'string') return null;
  const items = [...new Set(value.split(',').map(item => item.trim()).filter(Boolean))];
  if (items.length > maxItems || items.some(item => item.length > maxLength)) return null;
  return items;
}

usersRouter.patch('/me', avatarUpload.single('avatar'), async (req, res) => {
  const { name, username, bio = '', platforms = '', favouriteGames = '', removeAvatar = 'false' } = req.body ?? {};
  const platformList = parseList(platforms, 8, 30);
  const gameList = parseList(favouriteGames, 10, 80);
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 60 ||
      typeof username !== 'string' || !/^[a-zA-Z0-9_]{3,20}$/.test(username) ||
      typeof bio !== 'string' || bio.trim().length > 300 || !platformList || !gameList ||
      !['true', 'false'].includes(removeAvatar)) {
    return res.status(400).json({ message: 'Check your display name, username, bio and gaming preferences.' });
  }

  const fields = { name: name.trim(), username: username.toLowerCase(), bio: bio.trim(), platforms: platformList, favouriteGames: gameList };
  const update = { $set: fields };
  if (req.file) {
    const mime = imageType(req.file.buffer);
    if (!mime) return res.status(400).json({ message: 'Choose a PNG, JPEG or WebP avatar.' });
    fields.avatar = `/api/users/${req.user.id}/avatar?v=${randomUUID()}`;
    fields.avatarImage = req.file.buffer;
    fields.avatarType = mime;
  } else if (removeAvatar === 'true') {
    fields.avatar = '';
    update.$unset = { avatarImage: '', avatarType: '' };
  }

  try {
    const user = await User.findByIdAndUpdate(req.user._id, update, { returnDocument: 'after', runValidators: true });
    if (!user) return res.status(404).json({ message: 'Profile not found.' });
    res.json({ user: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'That username is already taken.' });
    throw error;
  }
});

usersRouter.get('/:id/avatar', async (req, res) => {
  const user = await User.findById(req.params.id).select('+avatarImage +avatarType');
  if (!user?.avatarImage) return res.status(404).json({ message: 'Avatar not found.' });
  res.set({ 'Content-Type': user.avatarType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-cache' }).send(user.avatarImage);
});
usersRouter.get('/:id', async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) return res.status(404).json({ message: 'Player not found.' });
  const followingCount = await User.countDocuments({ followers: user._id });
  res.json({ user: { ...player(user, req.user._id), followingCount } });
});

async function changeFollow(req, res, follow) {
  if (req.user._id.equals(req.params.id)) return res.status(400).json({ message: 'You cannot follow yourself.' });
  const update = follow ? { $addToSet: { followers: req.user._id } } : { $pull: { followers: req.user._id } };
  const user = await User.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after', timestamps: false });
  if (!user) return res.status(404).json({ message: 'Player not found.' });
  if (follow) await notify({ recipient: user._id, sender: req.user._id, type: 'follow' });
  res.json({ user: player(user, req.user._id) });
}

usersRouter.put('/:id/follow', (req, res) => changeFollow(req, res, true));
usersRouter.delete('/:id/follow', (req, res) => changeFollow(req, res, false));

usersRouter.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError) return res.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? 'Avatar must be smaller than 2 MB.' : 'Invalid avatar upload.' });
  next(error);
});



