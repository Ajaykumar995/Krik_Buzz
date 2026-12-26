const Ball = require('../models/Ball');
const Prediction = require('../models/Prediction');
const Match = require('../models/Match');
const { getBucketForRuns, calculatePredictionPoints } = require('../utils/cricketMath');

/**
 * Scores all unscored predictions for a completed over.
 * Idempotent: atomically updates only predictions where scored === false.
 */
async function scorePredictionsForOver(matchId, innings, over) {
  const balls = await Ball.find({ matchId, innings, over }).lean();
  if (!balls.length) return { scoredCount: 0, actualRuns: 0, actualBucket: '0-5' };

  const actualRuns = balls.reduce((sum, b) => sum + (b.runs || 0), 0);
  const actualBucket = getBucketForRuns(actualRuns);

  const unscoredPredictions = await Prediction.find({
    matchId,
    innings,
    over,
    scored: false,
  });

  let scoredCount = 0;
  for (const pred of unscoredPredictions) {
    const points = calculatePredictionPoints(pred.bucket, actualBucket);
    const updated = await Prediction.findOneAndUpdate(
      { _id: pred._id, scored: false },
      {
        $set: {
          actualRuns,
          actualBucket,
          points,
          scored: true,
        },
      },
      { new: true }
    );
    if (updated) {
      scoredCount += 1;
    }
  }

  return { scoredCount, actualRuns, actualBucket };
}

/**
 * Checks for any unscored predictions whose over has already completed
 * (based on match innings/legalBalls/status) and scores them from stored Ball data.
 */
async function scoreCompletedOversForMatch(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return 0;

  const currentOverIndex = Math.floor((match.legalBalls || 0) / 6);
  const unscored = await Prediction.find({ matchId, scored: false })
    .select('innings over')
    .lean();

  if (!unscored.length) return 0;

  const completedPairs = new Set();
  for (const p of unscored) {
    const isCompletedOver =
      match.status === 'completed' ||
      p.innings < match.innings ||
      (p.innings === match.innings && p.over < currentOverIndex);

    if (isCompletedOver) {
      completedPairs.add(`${p.innings}:${p.over}`);
    }
  }

  let totalScored = 0;
  for (const key of completedPairs) {
    const [innStr, ovStr] = key.split(':');
    const res = await scorePredictionsForOver(
      matchId,
      parseInt(innStr, 10),
      parseInt(ovStr, 10)
    );
    totalScored += res.scoredCount;
  }
  return totalScored;
}

/**
 * Aggregates leaderboard from stored scored prediction results.
 */
async function getMatchLeaderboard(matchId, limit = 25) {
  await scoreCompletedOversForMatch(matchId);

  const results = await Prediction.aggregate([
    { $match: { matchId, scored: true } },
    {
      $group: {
        _id: '$userId',
        userName: { $last: '$userName' },
        totalPoints: { $sum: '$points' },
        predictionsCount: { $sum: 1 },
        correctPredictions: {
          $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] },
        },
        adjacentPredictions: {
          $sum: { $cond: [{ $eq: ['$points', 3] }, 1, 0] },
        },
      },
    },
    {
      $sort: {
        totalPoints: -1,
        correctPredictions: -1,
        adjacentPredictions: -1,
        predictionsCount: 1,
        userName: 1,
      },
    },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        userId: { $toString: '$_id' },
        userName: 1,
        totalPoints: 1,
        predictionsCount: 1,
        correctPredictions: 1,
        exactHits: '$correctPredictions',
        adjacentPredictions: 1,
        accuracy: {
          $cond: [
            { $gt: ['$predictionsCount', 0] },
            {
              $round: [
                {
                  $multiply: [
                    { $divide: ['$correctPredictions', '$predictionsCount'] },
                    100,
                  ],
                },
                0,
              ],
            },
            0,
          ],
        },
      },
    },
  ]);

  return results.map((entry, idx) => ({
    rank: idx + 1,
    ...entry,
  }));
}

module.exports = {
  scorePredictionsForOver,
  scoreCompletedOversForMatch,
  getMatchLeaderboard,
};
