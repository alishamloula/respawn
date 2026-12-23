import 'dotenv/config';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';
import { createApp } from '../src/backend/app.js';
import { User } from '../src/backend/user.js';
import { Post } from '../src/backend/post.js';
import { Notification } from '../src/backend/notification.js';

const password = 'TestPassword123!';
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0YQAAAAASUVORK5CYII=', 'base64');

function multipart(fields, fileField, bytes = image, mime = 'image/png') {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, String(value));
  if (fileField) form.set(fileField, new Blob([bytes], { type: mime }), 'test.png');
  return form;
}

class Client {
  constructor(base) { this.base = base; this.cookie = ''; }
  async call(endpoint, method = 'GET', body, expected = 200) {
    const headers = {};
    if (this.cookie) headers.cookie = this.cookie;
    if (body !== undefined && !(body instanceof FormData)) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const response = await fetch(this.base + endpoint, { method, headers, body });
    const session = response.headers.getSetCookie()[0];
    if (session) this.cookie = session.split(';')[0];
    const type = response.headers.get('content-type') || '';
    const value = type.includes('application/json') ? await response.json() :
      response.status === 204 ? null : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, expected, `${method} ${endpoint}: ${JSON.stringify(value)}`);
    return value;
  }
}

test('Respawn end-to-end API regression', async t => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.APP_URL = 'http://localhost:5173';
  delete process.env.SMTP_HOST;
  const outbox = await mkdtemp(path.join(tmpdir(), 'respawn-test-mail-'));
  process.env.MAIL_OUTBOX_DIR = outbox;
  const dbName = 'respawn_test_' + randomUUID().replaceAll('-', '');
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/respawn';
  let server;
  try {
    await mongoose.connect(uri, { dbName });
    await Promise.all([User.init(), Post.init(), Notification.init()]);
    server = createApp().listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const owner = new Client(base);
    const visitor = new Client(base);
    const anonymous = new Client(base);
    let ownerId, visitorId, postId, secondPostId, commentId;

    await t.test('health and protected endpoints', async () => {
      assert.equal((await anonymous.call('/health')).status, 'ok');
      await anonymous.call('/posts', 'GET', undefined, 401);
      await anonymous.call('/notifications', 'GET', undefined, 401);
      await anonymous.call('/auth/me', 'GET', undefined, 401);
    });

    await t.test('registration, uniqueness and authentication', async () => {
      const first = await owner.call('/auth/register', 'POST', { name: 'Mira', username: 'mira', email: 'mira@example.test', password }, 201);
      ownerId = first.user.id;
      assert.equal(first.user.passwordHash, undefined);
      const second = await visitor.call('/auth/register', 'POST', { name: 'Leo', username: 'leo', email: 'leo@example.test', password }, 201);
      visitorId = second.user.id;
      await anonymous.call('/auth/register', 'POST', { name: 'Duplicate', username: 'mira', email: 'duplicate@example.test', password }, 409);
      await anonymous.call('/auth/login', 'POST', { identity: 'mira', password: 'incorrect' }, 401);
      assert.equal((await owner.call('/auth/me')).user.id, ownerId);
      await visitor.call('/auth/logout', 'POST', undefined, 204);
      await visitor.call('/auth/me', 'GET', undefined, 401);
      assert.equal((await visitor.call('/auth/login', 'POST', { identity: 'LEO', password })).user.id, visitorId);
    });

    await t.test('profile updates, upload and privacy', async () => {
      const updated = await owner.call('/users/me', 'PATCH', multipart({ name: 'Mira Chen', username: 'mira', bio: 'Puzzle fan', platforms: 'PC, Switch', favouriteGames: 'Portal 2, Celeste' }, 'avatar'));
      assert.equal(updated.user.bio, 'Puzzle fan');
      assert.equal(updated.user.platforms.length, 2);
      assert.ok(updated.user.avatar);
      const profile = await visitor.call('/users/' + ownerId);
      assert.equal(profile.user.name, 'Mira Chen');
      assert.equal(profile.user.email, undefined);
      assert.deepEqual(await visitor.call('/users/' + ownerId + '/avatar'), image);
      await visitor.call('/users/' + ownerId, 'PATCH', multipart({ name: 'Unauthorized' }), 404);
      await owner.call('/users/me', 'PATCH', multipart({ name: 'Mira', username: 'leo' }), 409);
    });

    await t.test('review CRUD, image upload and validation', async () => {
      const form = multipart({ gameTitle: 'Portal 2', rating: 10, text: 'A beautiful puzzle game.', tags: 'pc, puzzle' }, 'screenshot');
      const result = await owner.call('/posts', 'POST', form, 201);
      postId = result.post.id;
      assert.equal(result.post.author.avatar !== '', true);
      assert.deepEqual(await visitor.call('/posts/' + postId + '/image'), image);
      await visitor.call('/posts/' + postId, 'PATCH', multipart({ gameTitle: 'No', rating: 10, text: 'No' }), 404);
      await visitor.call('/posts/' + postId, 'DELETE', undefined, 404);
      await owner.call('/posts', 'POST', multipart({ gameTitle: 'Invalid', rating: 11, text: 'No' }), 400);
      await owner.call('/posts', 'POST', multipart({ gameTitle: 'Invalid image', rating: 8, text: 'No' }, 'screenshot', Buffer.from('not an image')), 400);
      const edited = await owner.call('/posts/' + postId, 'PATCH', multipart({ gameTitle: 'Portal 2', rating: 9, text: 'A revised puzzle review.', tags: 'pc, puzzle', removeImage: true }));
      assert.equal(edited.post.imageUrl, null);
      await visitor.call('/posts/' + postId + '/image', 'GET', undefined, 404);
    });

    await t.test('likes, comments, following and notifications', async () => {
      const like = await visitor.call('/posts/' + postId + '/like', 'PUT');
      assert.equal(like.likeCount, 1);
      assert.equal((await visitor.call('/posts/' + postId + '/like', 'PUT')).likeCount, 1);
      const comment = await visitor.call('/posts/' + postId + '/comments', 'POST', { text: 'Great co-op game!' }, 201);
      commentId = comment.comment.id;
      assert.equal((await owner.call('/posts/' + postId + '/comments')).comments[0].text, 'Great co-op game!');
      await owner.call('/posts/' + postId + '/comments/' + commentId, 'DELETE', undefined, 404);
      assert.equal((await visitor.call('/users/' + ownerId + '/follow', 'PUT')).user.following, true);
      assert.equal((await visitor.call('/posts?following=true')).posts[0].id, postId);
      await owner.call('/posts/' + postId + '/like', 'PUT');
      const list = await owner.call('/notifications');
      assert.equal(list.notifications.length, 3);
      assert.equal((await owner.call('/notifications/unread-count')).count, 3);
      assert.equal((await visitor.call('/notifications/unread-count')).count, 0);
      await visitor.call('/notifications/' + list.notifications[0].id + '/read', 'PATCH', undefined, 404);
      await owner.call('/notifications/' + list.notifications[0].id + '/read', 'PATCH');
      assert.equal((await owner.call('/notifications/unread-count')).count, 2);
      await owner.call('/notifications/read-all', 'PATCH');
      assert.equal((await owner.call('/notifications/unread-count')).count, 0);
      await visitor.call('/posts/' + postId + '/like', 'DELETE');
      assert.equal((await visitor.call('/posts/' + postId + '/like', 'PUT')).likeCount, 2);
      assert.equal((await owner.call('/notifications/unread-count')).count, 0);
      await visitor.call('/posts/' + postId + '/comments/' + commentId, 'DELETE');
      assert.equal((await owner.call('/posts/' + postId + '/comments')).comments.length, 0);
      await visitor.call('/users/' + ownerId + '/follow', 'DELETE');
      assert.equal((await visitor.call('/posts?following=true')).posts.length, 0);
    });

    await t.test('discovery, filtering, sorting and trend aggregation', async () => {
      secondPostId = (await visitor.call('/posts', 'POST', multipart({ gameTitle: 'PORTAL 2', rating: 7, text: 'Fun with friends.', tags: 'xbox' }), 201)).post.id;
      assert.equal((await owner.call('/posts?q=portal')).posts.length, 2);
      assert.equal((await owner.call('/posts?q=revised')).posts[0].id, postId);
      assert.equal((await owner.call('/posts?game=Portal%202&minRating=8&tag=pc')).posts[0].id, postId);
      assert.equal((await owner.call('/posts?sort=rating')).posts[0].id, postId);
      assert.equal((await owner.call('/posts?q=%5B.*%5D')).posts.length, 0);
      await owner.call('/posts?minRating=11', 'GET', undefined, 400);
      const games = await owner.call('/posts/trending');
      assert.equal(games.games[0].reviews, 2);
      assert.equal(games.games[0].averageRating, 8);
      assert.equal((await visitor.call('/users?q=Mira')).users[0].id, ownerId);
    });

    await t.test('password recovery, one-time token and old session invalidation', async () => {
      const response = await anonymous.call('/auth/forgot-password', 'POST', { email: 'mira@example.test' });
      const unknown = await anonymous.call('/auth/forgot-password', 'POST', { email: 'unknown@example.test' });
      assert.equal(response.message, unknown.message);
      const files = await readdir(outbox);
      assert.equal(files.length, 1);
      const message = JSON.parse(await readFile(path.join(outbox, files[0]), 'utf8'));
      const token = new URL(message.text.match(/https?:\/\/[^\s]+/)[0]).searchParams.get('token');
      assert.match(token, /^[a-f0-9]{64}$/);
      const stored = await User.findById(ownerId).select('+resetTokenHash');
      assert.notEqual(stored.resetTokenHash, token);
      const nextPassword = 'NewPassword456!';
      await anonymous.call('/auth/reset-password', 'POST', { token, password: nextPassword });
      await anonymous.call('/auth/reset-password', 'POST', { token, password: nextPassword }, 400);
      await owner.call('/auth/me', 'GET', undefined, 401);
      await owner.call('/auth/login', 'POST', { identity: 'mira', password }, 401);
      assert.equal((await owner.call('/auth/login', 'POST', { identity: 'mira@example.test', password: nextPassword })).user.id, ownerId);
    });

    await t.test('owner-only deletion and historical notification safety', async () => {
      await owner.call('/posts/' + postId, 'DELETE', undefined, 204);
      await visitor.call('/posts/' + postId, 'GET', undefined, 404);
      await visitor.call('/posts/' + postId + '/comments', 'GET', undefined, 404);
      assert.ok((await owner.call('/notifications')).notifications.some(item => item.type === 'like' && item.post === null));
      await visitor.call('/posts/' + secondPostId, 'DELETE', undefined, 204);
      assert.equal((await owner.call('/posts')).posts.length, 0);
    });
  } finally {
    if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    for (const file of await readdir(outbox)) await unlink(path.join(outbox, file));
    await rmdir(outbox);
  }
});
