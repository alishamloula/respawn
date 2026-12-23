import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  demoKey: { type: String, unique: true, sparse: true, select: false },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  sessionVersion: { type: Number, default: 0 },
  resetTokenHash: { type: String, select: false },
  resetTokenExpiresAt: { type: Date, select: false },
  avatar: { type: String, default: '' },
  avatarImage: { type: Buffer, select: false },
  avatarType: { type: String, select: false },
  bio: { type: String, default: '' },
  platforms: { type: [String], default: [] },
  favouriteGames: { type: [String], default: [] },
  followers: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] }
}, { timestamps: true });

userSchema.index({ followers: 1 });
userSchema.index({ resetTokenHash: 1 }, { sparse: true });
export const User = mongoose.model('User', userSchema);

export function publicUser(user) {
  return { id: user.id, username: user.username, name: user.name, email: user.email,
    avatar: user.avatar, bio: user.bio, platforms: user.platforms, favouriteGames: user.favouriteGames };
}




