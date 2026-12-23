import express from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { requireAuth } from './auth.js';
import { Post } from './post.js';
import { User } from './user.js';
import { imageType } from './images.js';
import { searchPattern } from './search.js';
import { notify } from './notification.js';

export const postsRouter = express.Router();
const screenshotLimitMb = process.env.VERCEL === '1' ? 4 : 5;
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: screenshotLimitMb * 1024 * 1024, files: 1, fields: 6, fieldSize: 16 * 1024 } });
const authorFields = 'name username avatar';

postsRouter.use(requireAuth);

function reviewFields(body, file) {
  const { gameTitle, rating, text, tags = '', removeImage = 'false' } = body ?? {};
  const score = Number(rating);
  if (typeof gameTitle !== 'string' || !gameTitle.trim() || gameTitle.trim().length > 120 ||
      !Number.isInteger(score) || score < 1 || score > 10 ||
      typeof text !== 'string' || !text.trim() || text.trim().length > 3000 ||
      typeof tags !== 'string' || !['true', 'false'].includes(removeImage)) {
    throw Object.assign(new Error('Enter a game title, rating from 1 to 10 and review of up to 3,000 characters.'), { status: 400 });
  }
  const tagList = [...new Set(tags.split(',').map(tag => tag.trim().toLowerCase()).filter(Boolean))];
  if (tagList.length > 8 || tagList.some(tag => tag.length > 25)) {
    throw Object.assign(new Error('Use up to 8 tags, each at most 25 characters.'), { status: 400 });
  }
  const fields = { gameTitle: gameTitle.trim(), rating: score, text: text.trim(), tags: tagList };
  if (file) {
    const type = imageType(file.buffer);
    if (!type) throw Object.assign(new Error('Upload a PNG, JPEG or WebP screenshot.'), { status: 400 });
    Object.assign(fields, { hasImage: true, screenshot: file.buffer, screenshotType: type });
  } else if (removeImage === 'true') {
    fields.hasImage = false;
  }
  return fields;
}

function serialize(post, viewerId) {
  return {
    id: post.id, author: post.author ? { id: post.author.id, name: post.author.name, username: post.author.username, avatar: post.author.avatar } : null,
    gameTitle: post.gameTitle, rating: post.rating, text: post.text, tags: post.tags,
    imageUrl: post.hasImage ? `/api/posts/${post.id}/image?v=${post.updatedAt.getTime()}` : null,
    likeCount: post.likes.length, liked: post.likes.some(id => id.equals(viewerId)), commentCount: post.comments.length,
    createdAt: post.createdAt, updatedAt: post.updatedAt
  };
}

postsRouter.param('id', (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return res.status(404).json({ message: 'Review not found.' });
  next();
});

postsRouter.get('/', async (req, res) => {
  const page = Number(req.query.page ?? 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) return res.status(400).json({ message: 'Invalid page.' });
  const filter = {};
  if (req.query.mine === 'true') filter.author = req.user._id;
  else if (req.query.author) {
    if (!mongoose.isObjectIdOrHexString(req.query.author)) return res.status(400).json({ message: 'Invalid player.' });
    filter.author = req.query.author;
  } else if (req.query.following === 'true') {
    const followedIds = await User.distinct('_id', { followers: req.user._id });
    filter.author = { $in: followedIds };
  }
  const { q, tag, game, minRating, sort = 'latest' } = req.query;
  if ([q, tag, game].some(value => value !== undefined && (typeof value !== 'string' || value.length > 120))) {
    return res.status(400).json({ message: 'Invalid search filter.' });
  }
  const query = searchPattern(q ?? '');
  if (query) filter.$or = [{ gameTitle: query }, { text: query }, { tags: query }];
  if (tag?.trim()) filter.tags = tag.trim().toLowerCase();
  if (game?.trim()) filter.$expr = { $eq: [{ $toLower: '$gameTitle' }, { $literal: game.trim().toLowerCase() }] };
  if (minRating !== undefined && minRating !== '') {
    const score = Number(minRating);
    if (typeof minRating !== 'string' || !Number.isInteger(score) || score < 1 || score > 10) return res.status(400).json({ message: 'Invalid minimum rating.' });
    filter.rating = { $gte: score };
  }
  if (!['latest', 'rating'].includes(sort)) return res.status(400).json({ message: 'Invalid sort order.' });
  const order = sort === 'rating' ? { rating: -1, createdAt: -1, _id: -1 } : { createdAt: -1, _id: -1 };
  const posts = await Post.find(filter).sort(order).skip((page - 1) * 12).limit(13).populate('author', authorFields);
  res.json({ posts: posts.slice(0, 12).map(post => serialize(post, req.user._id)), hasMore: posts.length > 12 });
});

postsRouter.get('/trending', async (_req, res) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const games = await Post.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: {
      _id: { $toLower: '$gameTitle' },
      gameTitle: { $first: '$gameTitle' },
      reviews: { $sum: 1 },
      averageRating: { $avg: '$rating' },
      interactions: { $sum: { $add: [
        { $size: { $ifNull: ['$likes', []] } },
        { $size: { $ifNull: ['$comments', []] } }
      ] } }
    } },
    { $set: { activity: { $add: ['$reviews', '$interactions'] } } },
    { $sort: { activity: -1, reviews: -1, averageRating: -1, _id: 1 } },
    { $limit: 8 },
    { $project: { _id: 0, gameTitle: 1, reviews: 1, averageRating: { $round: ['$averageRating', 1] }, interactions: 1 } }
  ]);
  res.json({ games });
});
postsRouter.post('/', upload.single('screenshot'), async (req, res) => {
  const fields = reviewFields(req.body, req.file);
  const post = await Post.create({ ...fields, author: req.user._id });
  await post.populate('author', authorFields);
  res.status(201).json({ post: serialize(post, req.user._id) });
});

async function changeLike(req, res, liked) {
  const update = liked ? { $addToSet: { likes: req.user._id } } : { $pull: { likes: req.user._id } };
  const post = await Post.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after', timestamps: false }).select('likes author');
  if (!post) return res.status(404).json({ message: 'Review not found.' });
  if (liked) await notify({ recipient: post.author, sender: req.user._id, type: 'like', post: post._id });
  res.json({ liked: post.likes.some(id => id.equals(req.user._id)), likeCount: post.likes.length });
}

postsRouter.put('/:id/like', (req, res) => changeLike(req, res, true));
postsRouter.delete('/:id/like', (req, res) => changeLike(req, res, false));

function serializeComment(comment) {
  return {
    id: comment.id, text: comment.text, createdAt: comment.createdAt,
    author: comment.author ? { id: comment.author.id, name: comment.author.name, username: comment.author.username, avatar: comment.author.avatar } : null
  };
}

postsRouter.get('/:id/comments', async (req, res) => {
  const post = await Post.findById(req.params.id).select('comments').populate('comments.author', authorFields);
  if (!post) return res.status(404).json({ message: 'Review not found.' });
  res.json({ comments: post.comments.map(serializeComment) });
});

postsRouter.post('/:id/comments', async (req, res) => {
  const text = req.body?.text;
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 1000) {
    return res.status(400).json({ message: 'Enter a comment of 1–1,000 characters.' });
  }
  const id = new mongoose.Types.ObjectId();
  const post = await Post.findByIdAndUpdate(req.params.id, { $push: { comments: { _id: id, author: req.user._id, text: text.trim() } } },
    { returnDocument: 'after', runValidators: true, timestamps: false }).select('comments author').populate('comments.author', authorFields);
  if (!post) return res.status(404).json({ message: 'Review not found.' });
  await notify({ recipient: post.author, sender: req.user._id, type: 'comment', post: post._id, comment: id });
  res.status(201).json({ comment: serializeComment(post.comments.id(id)), commentCount: post.comments.length });
});

postsRouter.delete('/:id/comments/:commentId', async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.commentId)) return res.status(404).json({ message: 'Comment not found.' });
  const match = { _id: req.params.commentId, author: req.user._id };
  const post = await Post.findOneAndUpdate({ _id: req.params.id, comments: { $elemMatch: match } },
    { $pull: { comments: match } }, { returnDocument: 'after', timestamps: false }).select('comments');
  if (!post) return res.status(404).json({ message: 'Your comment was not found.' });
  res.json({ commentCount: post.comments.length });
});
postsRouter.get('/:id/image', async (req, res) => {
  const post = await Post.findById(req.params.id).select('+screenshot +screenshotType');
  if (!post?.hasImage || !post.screenshot) return res.status(404).json({ message: 'Screenshot not found.' });
  res.set({ 'Content-Type': post.screenshotType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-cache' }).send(post.screenshot);
});

postsRouter.get('/:id', async (req, res) => {
  const post = await Post.findById(req.params.id).populate('author', authorFields);
  if (!post) return res.status(404).json({ message: 'Review not found.' });
  res.json({ post: serialize(post, req.user._id) });
});

postsRouter.patch('/:id', upload.single('screenshot'), async (req, res) => {
  const fields = reviewFields(req.body, req.file);
  const update = { $set: fields };
  if (fields.hasImage === false) update.$unset = { screenshot: '', screenshotType: '' };
  const post = await Post.findOneAndUpdate({ _id: req.params.id, author: req.user._id }, update, { returnDocument: 'after', runValidators: true }).populate('author', authorFields);
  if (!post) return res.status(404).json({ message: 'Your review was not found.' });
  res.json({ post: serialize(post, req.user._id) });
});

postsRouter.delete('/:id', async (req, res) => {
  const post = await Post.findOneAndDelete({ _id: req.params.id, author: req.user._id });
  if (!post) return res.status(404).json({ message: 'Your review was not found.' });
  res.status(204).end();
});

postsRouter.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError) return res.status(400).json({ message: error.code === 'LIMIT_FILE_SIZE' ? `Screenshot must be smaller than ${screenshotLimitMb} MB.` : 'Invalid screenshot upload.' });
  if (error.status === 400) return res.status(400).json({ message: error.message });
  next(error);
});






