const mongoose = require('mongoose');

const alertLogSchema = new mongoose.Schema(
  {
    passCode: {
      type: String,
      required: true,
      index: true,
    },
    fullName: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
      default: '',
    },
    groupSize: {
      type: Number,
      default: 1,
    },
    type: {
      type: String,
      enum: ['TEN_MIN_WARNING', 'OVERTIME_ALERT', 'CHECK_IN', 'CHECK_OUT'],
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    remainingMinutes: {
      type: Number,
      default: 0,
    },
    penaltyAmount: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AlertLog', alertLogSchema);
