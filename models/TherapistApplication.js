const mongoose = require('mongoose');

const therapistApplicationSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phoneNumber: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    licenseOrCertificate: { type: String, required: true, trim: true },
    specialty: { type: String, required: true, trim: true },
    languagesSpoken: [{ type: String }],
    bio: { type: String, required: true, trim: true },
    profilePhoto: { type: String, default: '' },
    status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TherapistApplication', therapistApplicationSchema);