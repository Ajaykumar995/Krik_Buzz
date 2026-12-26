function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

function calculateRunRate(runs, legalBalls) {
  if (!legalBalls || legalBalls <= 0) {
    return 0;
  }
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

function getCurrentOverIndex(legalBalls) {
  return Math.floor(Math.max(0, legalBalls) / 6);
}

const BUCKETS = ['0-5', '6-10', '11+'];

function getBucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

function calculatePredictionPoints(predictedBucket, actualBucket) {
  const predIdx = BUCKETS.indexOf(predictedBucket);
  const actualIdx = BUCKETS.indexOf(actualBucket);
  if (predIdx === -1 || actualIdx === -1) return 0;

  const diff = Math.abs(predIdx - actualIdx);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

module.exports = {
  formatOvers,
  calculateRunRate,
  getCurrentOverIndex,
  BUCKETS,
  getBucketForRuns,
  calculatePredictionPoints,
};
