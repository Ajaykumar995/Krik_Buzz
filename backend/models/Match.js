const mongoose = require('mongoose');

const teamSchema = new mongoose.Schema(
  {
    id: { type: Number, default: null },
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    logo: { type: String, default: '' },
    players: { type: [String], default: [] },
  },
  { _id: false }
);

const inningsSummarySchema = new mongoose.Schema(
  {
    inning: { type: Number, required: true },
    teamId: { type: Number, default: null },
    teamName: { type: String, default: '' },
    teamShortName: { type: String, default: '' },
    score: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    overs: { type: String, default: '0.0' },
  },
  { _id: false }
);

const battingStatSchema = new mongoose.Schema(
  {
    playerId: { type: Number, default: null },
    name: { type: String, required: true },
    teamId: { type: Number, default: null },
    scoreboard: { type: String, default: 'S1' },
    runs: { type: Number, default: 0 },
    balls: { type: Number, default: 0 },
    fours: { type: Number, default: 0 },
    sixes: { type: Number, default: 0 },
    strikeRate: { type: Number, default: 0 },
    active: { type: Boolean, default: false },
    isOut: { type: Boolean, default: false },
  },
  { _id: false }
);

const bowlingStatSchema = new mongoose.Schema(
  {
    playerId: { type: Number, default: null },
    name: { type: String, required: true },
    teamId: { type: Number, default: null },
    scoreboard: { type: String, default: 'S1' },
    overs: { type: Number, default: 0 },
    maidens: { type: Number, default: 0 },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    wides: { type: Number, default: 0 },
    noballs: { type: Number, default: 0 },
    economy: { type: Number, default: 0 },
    active: { type: Boolean, default: false },
  },
  { _id: false }
);

const lineupPlayerSchema = new mongoose.Schema(
  {
    playerId: { type: Number, default: null },
    name: { type: String, required: true },
    teamId: { type: Number, default: null },
    teamShortName: { type: String, default: '' },
    position: { type: String, default: '' },
    captain: { type: Boolean, default: false },
    wicketkeeper: { type: Boolean, default: false },
    substitution: { type: Boolean, default: false },
    battingStyle: { type: String, default: '' },
    bowlingStyle: { type: String, default: '' },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    source: {
      type: String,
      enum: ['demo', 'sportmonks'],
      default: 'demo',
    },
    providerMatchId: {
      type: Number,
      default: null,
    },
    category: {
      type: String,
      enum: ['live', 'upcoming', 'recent', 'demo'],
      default: 'demo',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    leagueName: { type: String, default: '' },
    leagueLogo: { type: String, default: '' },
    matchStatusText: { type: String, default: '' },
    note: { type: String, default: '' },
    startingAt: { type: Date, default: null },
    venue: {
      name: { type: String, default: '' },
      city: { type: String, default: '' },
    },
    toss: {
      winnerName: { type: String, default: '' },
      elected: { type: String, default: '' },
    },
    teamA: { type: teamSchema, required: true },
    teamB: { type: teamSchema, required: true },
    innings: { type: Number, default: 1, min: 1, max: 4 },
    battingTeam: { type: String, default: '' },
    bowlingTeam: { type: String, default: '' },
    runs: { type: Number, default: 0, min: 0 },
    wickets: { type: Number, default: 0, min: 0, max: 10 },
    legalBalls: { type: Number, default: 0, min: 0 },
    overs: { type: String, default: '0.0' },
    runRate: { type: Number, default: 0 },
    currentSeq: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['live', 'upcoming', 'innings_break', 'completed'],
      default: 'live',
    },
    isLive: { type: Boolean, default: true },
    maxOvers: { type: Number, default: 20 },
    striker: { type: String, default: '' },
    nonStriker: { type: String, default: '' },
    currentBowler: { type: String, default: '' },
    battingOrderIndex: { type: Number, default: 2 },
    bowlerIndex: { type: Number, default: 0 },
    target: { type: Number, default: null },
    firstInningsSummary: {
      runs: { type: Number, default: null },
      wickets: { type: Number, default: null },
      overs: { type: String, default: null },
      battingTeam: { type: String, default: null },
    },
    inningsList: { type: [inningsSummarySchema], default: [] },
    battingStats: { type: [battingStatSchema], default: [] },
    bowlingStats: { type: [bowlingStatSchema], default: [] },
    lineup: { type: [lineupPlayerSchema], default: [] },
    lastUpdatedAt: { type: Date, default: Date.now },
    isStale: { type: Boolean, default: false },
    staleReason: { type: String, default: '' },
  },
  {
    timestamps: true,
  }
);

matchSchema.index({ source: 1, category: 1 });

module.exports = mongoose.model('Match', matchSchema);
