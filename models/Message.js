const mongoose = require('mongoose');

const replySchema = new mongoose.Schema(
  {
    fromAdmin: { type: Boolean, required: true },
    text: { type: String, default: '' },
    attachmentUrl: { type: String, default: '' },
    attachmentName: { type: String, default: '' },
    sentAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const messageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    contact: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['UNREAD', 'OPEN', 'RESOLVED', 'REPLIED'],
      default: 'UNREAD',
    },
    replies: [replySchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Message', messageSchema);