const mongoose = require('mongoose');

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, default: 'SoulCheck Admin', trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    resetOtp: { type: String, default: null },
    resetOtpExpires: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Admin', adminSchema);