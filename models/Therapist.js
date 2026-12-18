const mongoose = require('mongoose');

const therapistSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    title: { type: String, default: 'Licensed Therapist', trim: true },
    specialty: { type: String, required: true, trim: true },
    experienceYears: { type: Number, default: 1 },
    bio: { type: String, default: '' },
    approach: { type: String, default: '' },
    approaches: [
      {
        title: { type: String, trim: true },
        description: { type: String, trim: true },
        icon: { type: String, default: '🧠' },
      },
    ],
    languages: [{ type: String }],
    specializations: [{ type: String }],
    avatar: { type: String, default: '' },
    rating: { type: Number, default: 4.8 },
    sessionsCount: { type: Number, default: 0 },
    wouldRecommend: { type: Number, default: 98 },
    price30Min: { type: Number, default: 5000 },
    price60Min: { type: Number, default: 9000 },
    reviews: [
      {
        author: { type: String, trim: true },
        rating: { type: Number, default: 5 },
        comment: { type: String, trim: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    status: {
      type: String,
      enum: ['Active', 'Pending', 'Inactive'],
      default: 'Active',
    },
    isActive: { type: Boolean, default: true },
    weeklySchedule: {
      monday: { type: [String], default: [] },
      tuesday: { type: [String], default: ['9:00 AM', '11:30 AM', '2:00 PM'] },
      wednesday: { type: [String], default: [] },
      thursday: { type: [String], default: ['9:00 AM', '11:30 AM', '2:00 PM'] },
      friday: { type: [String], default: ['9:00 AM', '11:30 AM', '2:00 PM'] },
      saturday: { type: [String], default: [] },
      sunday: { type: [String], default: [] },
    },
    dateOverrides: [{ type: String }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Therapist', therapistSchema);