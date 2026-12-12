const mongoose = require('mongoose');

const templeConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'MAIN_KOVIL',
      unique: true,
    },
    templeName: {
      type: String,
      default: 'Sri Arulmigu 3D Kovil',
    },
    maxCapacity: {
      type: Number,
      default: 500,
      min: 1,
    },
    allowedDurationMinutes: {
      type: Number,
      default: 30,
      min: 1,
    },
    alertBeforeMinutes: {
      type: Number,
      default: 10,
      min: 1,
    },
    penaltySlabMinutes: {
      type: Number,
      default: 5,
      min: 1,
    },
    penaltyPerSlab: {
      type: Number,
      default: 20,
      min: 0,
    },
    currencySymbol: {
      type: String,
      default: '₹',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TempleConfig', templeConfigSchema);
