const mongoose = require('mongoose');

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      index: true,
    },
    providerEventId: {
      type: String,
      default: null,
    },
    seq: {
      type: Number,
      required: true,
      min: 1,
    },
    innings: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
      max: 4,
    },
    over: {
      type: Number,
      required: true,
      min: 0,
    },
    ballInOver: {
      type: Number,
      required: true,
      min: 1,
    },
    batsman: {
      type: String,
      required: true,
    },
    nonStriker: {
      type: String,
      default: '',
    },
    bowler: {
      type: String,
      required: true,
    },
    runs: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    batRuns: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    extraRuns: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    extraType: {
      type: String,
      enum: ['none', 'wide', 'noball', 'bye', 'legbye'],
      default: 'none',
    },
    isLegal: {
      type: Boolean,
      required: true,
      default: true,
    },
    isWicket: {
      type: Boolean,
      required: true,
      default: false,
    },
    wicketType: {
      type: String,
      enum: ['none', 'bowled', 'caught', 'lbw', 'runout', 'stumped', 'out'],
      default: 'none',
    },
    dismissedPlayer: {
      type: String,
      default: null,
    },
    isBoundary: {
      type: Boolean,
      default: false,
    },
    boundaryType: {
      type: String,
      enum: ['none', '4', '6'],
      default: 'none',
    },
    label: {
      type: String,
      required: true,
    },
    scoreSnapshot: {
      runs: { type: Number, required: true },
      wickets: { type: Number, required: true },
      overs: { type: String, required: true },
      runRate: { type: Number, required: true },
      legalBalls: { type: Number, required: true },
    },
    commentary: {
      type: String,
      default: '',
    },
    commentaryStatus: {
      type: String,
      enum: ['pending', 'ready', 'failed'],
      default: 'pending',
    },
  },
  {
    timestamps: true,
  }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, over: 1 });
ballSchema.index(
  { matchId: 1, providerEventId: 1 },
  {
    unique: true,
    partialFilterExpression: { providerEventId: { $type: 'string' } },
  }
);

module.exports = mongoose.model('Ball', ballSchema);
