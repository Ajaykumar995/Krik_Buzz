const Match = require('../models/Match');
const Ball = require('../models/Ball');
const Prediction = require('../models/Prediction');
const { BUCKETS } = require('../utils/cricketMath');
const { getMatchLeaderboard } = require('../services/predictionService');

async function createPrediction(req, res) {
  try {
    const { id } = req.params;
    const { innings, over, bucket } = req.body;

    if (![1, 2].includes(Number(innings))) {
      return res.status(400).json({ error: 'Innings must be 1 or 2' });
    }
    const overNum = Number(over);
    if (!Number.isInteger(overNum) || overNum < 0) {
      return res.status(400).json({ error: 'Over must be a non-negative integer' });
    }
    if (!BUCKETS.includes(bucket)) {
      return res.status(400).json({ error: 'Bucket must be one of: 0-5, 6-10, 11+' });
    }

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    if (overNum >= match.maxOvers) {
      return res.status(400).json({ error: `Over cannot exceed ${match.maxOvers - 1}` });
    }

    const inningsNum = Number(innings);
    if (inningsNum < match.innings) {
      return res.status(400).json({ error: 'Predictions for a completed innings are locked' });
    }

    if (inningsNum === match.innings) {
      const currentOverIndex = Math.floor(match.legalBalls / 6);
      if (overNum < currentOverIndex) {
        return res.status(400).json({ error: 'Predictions for past overs are locked' });
      }
      const overAlreadyStarted = await Ball.exists({
        matchId: id,
        innings: inningsNum,
        over: overNum,
      });
      if (overAlreadyStarted) {
        return res.status(400).json({
          error: `Over ${overNum + 1} has already begun; predictions are locked`,
        });
      }
    }

    const prediction = await Prediction.create({
      matchId: id,
      userId: req.user._id,
      userName: req.user.name,
      innings: inningsNum,
      over: overNum,
      bucket,
    });

    return res.status(201).json({ prediction });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        error: 'You have already submitted a prediction for this innings and over',
      });
    }
    return res.status(500).json({ error: 'Failed to submit prediction' });
  }
}

async function getLeaderboard(req, res) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const leaderboard = await getMatchLeaderboard(id);
    return res.status(200).json({ leaderboard });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
}

async function getMyPredictions(req, res) {
  try {
    const { id } = req.params;
    const predictions = await Prediction.find({
      matchId: id,
      userId: req.user._id,
    })
      .sort({ innings: -1, over: -1 })
      .limit(20)
      .lean();

    return res.status(200).json({ predictions });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch user predictions' });
  }
}

module.exports = {
  createPrediction,
  getLeaderboard,
  getMyPredictions,
};
