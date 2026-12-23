import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../src/backend/user.js';
import { Post } from '../src/backend/post.js';
import { Notification, notify } from '../src/backend/notification.js';

if (process.env.NODE_ENV === 'production') throw new Error('Demo seeding is for development databases.');
if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in .env before seeding.');
const password = process.env.DEMO_PASSWORD || 'RespawnDemo!2026';

const players = [
  { key: 'mira', name: 'Mira Chen', bio: 'Demo player. I chase secrets, cosy evenings and a really good boss fight.', platforms: ['PC', 'Nintendo Switch'], favouriteGames: ['Hollow Knight', 'Stardew Valley', 'Celeste'] },
  { key: 'leo', name: 'Leo Park', bio: 'Demo player. Story-rich worlds and open-world detours are my favourite things.', platforms: ['PlayStation', 'PC'], favouriteGames: ['Elden Ring', 'Ghost of Tsushima', 'Control'] },
  { key: 'noor', name: 'Noor Ahmed', bio: 'Demo player. Co-op sessions and clever systems. Always up for one more run.', platforms: ['PC', 'Xbox'], favouriteGames: ['Hades', 'Deep Rock Galactic', 'Portal 2'] },
  { key: 'kai', name: 'Kai Cooper', bio: 'Demo player. Racing, indie adventures and anything with a great soundtrack.', platforms: ['Xbox', 'Steam Deck'], favouriteGames: ['Forza Horizon 5', 'Hades', 'Outer Wilds'] }
];

const reviews = [
  { key: 'hollow-mira', player: 'mira', gameTitle: 'Hollow Knight', rating: 10, tags: ['metroidvania', 'indie', 'switch'], text: 'Hallownest rewards patience and curiosity. I loved how every shortcut made the world feel a little more familiar, and the quiet areas between challenging encounters gave me time to breathe. The combat feels fair even when it is tough. A game I still think about long after the credits.' },
  { key: 'elden-leo', player: 'leo', gameTitle: 'Elden Ring', rating: 9, tags: ['rpg', 'open-world', 'playstation'], text: 'The best moments were the discoveries I made while ignoring the obvious route. Combat has enough depth to make retrying a difficult encounter feel worthwhile. Some quests are difficult to follow, but the world invites exploration in a way few others do.' },
  { key: 'hades-noor', player: 'noor', gameTitle: 'Hades', rating: 10, tags: ['roguelike', 'action', 'pc'], text: 'Every run feels like a small new story. Experimenting with weapon builds is rewarding, and the dialogue makes returning to the house after a defeat feel like progress. The music and responsive controls make it ridiculously easy to play one more run.' },
  { key: 'stardew-mira', player: 'mira', gameTitle: 'Stardew Valley', rating: 9, tags: ['simulation', 'cozy', 'switch'], text: 'A wonderful game to unwind with. The seasons make your farm feel alive and there is always another small project to work toward. I especially enjoyed the community events and the freedom to set my own pace.' },
  { key: 'portal-noor', player: 'noor', gameTitle: 'Portal 2', rating: 10, tags: ['puzzle', 'co-op', 'pc'], text: 'The puzzles introduce new ideas with remarkable clarity. The co-op campaign is my favourite part because solving a room together feels genuinely collaborative. The writing is still funny even on a replay.' },
  { key: 'forza-kai', player: 'kai', gameTitle: 'Forza Horizon 5', rating: 8, tags: ['racing', 'open-world', 'xbox'], text: 'Driving around the map is a relaxing escape, especially when exploring with friends. The car selection is huge and the handling is approachable. The sheer number of activities can feel overwhelming, but the moment-to-moment racing is excellent.' },
  { key: 'hades-kai', player: 'kai', gameTitle: 'Hades', rating: 9, tags: ['roguelike', 'action', 'steam-deck'], text: 'Perfect for short sessions on a handheld. I usually plan to play for twenty minutes and end up completing several runs. The character interactions are as satisfying as finding a powerful combination of boons.' },
  { key: 'outerwilds-kai', player: 'kai', gameTitle: 'Outer Wilds', rating: 10, tags: ['adventure', 'puzzle', 'indie'], text: 'This game made me feel like an actual explorer. Curiosity is the progression system, and putting the pieces together is incredibly rewarding. Go in with as little prior knowledge as possible and take your time.' },
  { key: 'celeste-mira', player: 'mira', gameTitle: 'Celeste', rating: 9, tags: ['platformer', 'indie', 'pc'], text: 'An honest, thoughtful story built around precise movement. The difficulty is real, but quick restarts encourage you to keep trying. The mountain is memorable because the mechanics and the narrative build on each other.' },
  { key: 'control-leo', player: 'leo', gameTitle: 'Control', rating: 8, tags: ['action', 'adventure', 'playstation'], text: 'The Oldest House is full of atmosphere. Throwing objects around during combat feels great, and the strange documents scattered throughout the world are worth reading. Exploration is a highlight, even when the map is confusing.' }
];

await mongoose.connect(process.env.MONGODB_URI);
try {
  await Promise.all([User.init(), Post.init(), Notification.init()]);
  const accounts = {};
  const posts = {};
  for (const profile of players) {
    let user = await User.findOne({ demoKey: profile.key });
    if (!user) {
      user = await User.create({
        demoKey: profile.key, username: 'demo_' + profile.key, email: 'demo+' + profile.key + '@respawn.example',
        name: profile.name, bio: profile.bio, platforms: profile.platforms, favouriteGames: profile.favouriteGames,
        passwordHash: await bcrypt.hash(password, 12)
      });
    }
    accounts[profile.key] = user;
  }
  for (const review of reviews) {
    const { key, player, ...fields } = review;
    let post = await Post.findOne({ demoKey: key });
    if (!post) post = await Post.create({ ...fields, demoKey: key, author: accounts[player]._id });
    posts[key] = post;
  }
  const relationships = [['leo', 'mira'], ['noor', 'mira'], ['kai', 'noor'], ['mira', 'kai']];
  for (const [sender, recipient] of relationships) {
    await User.updateOne({ _id: accounts[recipient]._id }, { $addToSet: { followers: accounts[sender]._id } }, { timestamps: false });
    await notify({ sender: accounts[sender]._id, recipient: accounts[recipient]._id, type: 'follow' });
  }
  const likes = [['leo', 'hollow-mira'], ['noor', 'hollow-mira'], ['kai', 'hades-noor'], ['mira', 'hades-noor'], ['noor', 'elden-leo'], ['mira', 'outerwilds-kai'], ['leo', 'portal-noor'], ['kai', 'stardew-mira']];
  for (const [sender, key] of likes) {
    const post = posts[key];
    await Post.updateOne({ _id: post._id }, { $addToSet: { likes: accounts[sender]._id } }, { timestamps: false });
    await notify({ sender: accounts[sender]._id, recipient: post.author, type: 'like', post: post._id });
  }
  const comments = [
    ['leo', 'hollow-mira', 'The soundtrack really makes those quiet moments unforgettable.'],
    ['mira', 'hades-noor', 'The dialogue after a failed run is such a clever design choice.'],
    ['kai', 'portal-noor', 'The co-op levels are brilliant with a friend who has never played before.'],
    ['noor', 'elden-leo', 'The feeling of discovering an area by accident is hard to beat.']
  ];
  for (const [sender, key, text] of comments) {
    const post = posts[key];
    let stored = await Post.findOne({ _id: post._id, comments: { $elemMatch: { author: accounts[sender]._id, text } } }).select('comments');
    let comment = stored?.comments.find(item => item.author.equals(accounts[sender]._id) && item.text === text);
    if (!comment) {
      const id = new mongoose.Types.ObjectId();
      stored = await Post.findByIdAndUpdate(post._id, { $push: { comments: { _id: id, author: accounts[sender]._id, text } } }, { returnDocument: 'after', timestamps: false }).select('comments');
      comment = stored.comments.id(id);
    }
    await notify({ sender: accounts[sender]._id, recipient: post.author, type: 'comment', post: post._id, comment: comment._id });
  }
  console.log(`Demo ready: ${players.length} players, ${reviews.length} reviews, with likes, comments and notifications.`);
  console.log('Sign in as demo_mira using the documented demo password (or your DEMO_PASSWORD override).');
} finally {
  await mongoose.disconnect();
}

