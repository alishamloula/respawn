import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, maxlength: 1000 }
}, { timestamps: true });

const postSchema = new mongoose.Schema({
  demoKey: { type: String, unique: true, sparse: true, select: false },
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  gameTitle: { type: String, required: true, trim: true, maxlength: 120 },
  rating: { type: Number, required: true, min: 1, max: 10 },
  text: { type: String, required: true, trim: true, maxlength: 3000 },
  tags: { type: [String], default: [] },
  likes: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
  comments: { type: [commentSchema], default: [] },
  hasImage: { type: Boolean, default: false },
  screenshot: { type: Buffer, select: false },
  screenshotType: { type: String, select: false }
}, { timestamps: true });

postSchema.index({ createdAt: -1, _id: -1 });
export const Post = mongoose.model('Post', postSchema);


