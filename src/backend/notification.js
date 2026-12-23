import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['like', 'comment', 'follow'], required: true },
  eventKey: { type: String, required: true, unique: true },
  post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
  comment: { type: mongoose.Schema.Types.ObjectId, default: null },
  read: { type: Boolean, default: false }
}, { timestamps: true });

notificationSchema.index({ recipient: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ recipient: 1, read: 1 });

export const Notification = mongoose.model('Notification', notificationSchema);

export async function notify({ recipient, sender, type, post = null, comment = null }) {
  if (!recipient || !sender || String(recipient) === String(sender)) return;
  const eventKey = [type, recipient, sender, post, comment].map(value => value ? String(value) : '').join(':');
  try {
    await Notification.updateOne({ eventKey }, {
      $setOnInsert: { eventKey, recipient, sender, type, post, comment, read: false, createdAt: new Date(), updatedAt: new Date() }
    }, { upsert: true, timestamps: false });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}
