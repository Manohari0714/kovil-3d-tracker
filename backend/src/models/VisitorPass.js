const mongoose = require('mongoose');

const visitorPassSchema = new mongoose.Schema(
  {
    passCode: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    groupSize: {
      type: Number,
      default: 1,
      min: 1,
      max: 10,
    },
    avatarColor: {
      type: String,
      default: '#FF7A00',
    },
    status: {
      type: String,
      enum: ['REGISTERED', 'INSIDE', 'EXITED', 'CANCELLED'],
      default: 'REGISTERED',
      index: true,
    },
    zone: {
      type: String,
      enum: ['IN_GATE', 'PRAKARAM', 'MANDAPAM', 'SANCTUM', 'OUT_GATE'],
      default: 'IN_GATE',
    },
    registeredAt: {
      type: Date,
      default: Date.now,
    },
    enteredAt: {
      type: Date,
      default: null,
    },
    expectedExitAt: {
      type: Date,
      default: null,
    },
    exitedAt: {
      type: Date,
      default: null,
    },
    durationMinutes: {
      type: Number,
      default: 0,
    },
    overtimeMinutes: {
      type: Number,
      default: 0,
    },
    penaltyAmount: {
      type: Number,
      default: 0,
    },
    penaltyPaid: {
      type: Boolean,
      default: false,
    },
    alertSentAt: {
      type: Date,
      default: null,
    },
    alertMessage: {
      type: String,
      default: null,
    },
    overtimeAlertSentAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true, collection: 'data' }
);

module.exports = mongoose.model('VisitorPass', visitorPassSchema);
