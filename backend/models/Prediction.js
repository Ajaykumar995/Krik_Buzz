const mongoose = require('mongoose');

const predictionSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },
    innings: {
      type: Number,
      required: true,
      min: 1,
      max: 2,
    },
    over: {
      type: Number,
      required: true,
      min: 0,
    },
    bucket: {
      type: String,
      enum: ['0-5', '6-10', '11+'],
      required: true,
    },
    actualRuns: {
      type: Number,
      default: null,
    },
    actualBucket: {
      type: String,
      enum: ['0-5', '6-10', '11+', null],
      default: null,
    },
    points: {
      type: Number,
      default: 0,
    },
    scored: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

predictionSchema.index(
  { matchId: 1, userId: 1, innings: 1, over: 1 },
  { unique: true }
);
predictionSchema.index({ matchId: 1, innings: 1, over: 1, scored: 1 });
predictionSchema.index({ matchId: 1, scored: 1, userId: 1 });

module.exports = mongoose.model('Prediction', predictionSchema);
