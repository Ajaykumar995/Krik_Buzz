const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { createChatRateLimiter } = require('../middleware/rateLimit');
const {
  getMatches,
  getMatchById,
  getMatchBalls,
  askMatch,
  syncMatchEndpoint,
} = require('../controllers/matchController');
const {
  createPrediction,
  getLeaderboard,
  getMyPredictions,
} = require('../controllers/predictionController');
const {
  postChatMessage,
  getChatMessages,
} = require('../controllers/chatController');

const router = express.Router();
const chatRateLimiter = createChatRateLimiter({ windowMs: 10000, maxRequests: 5 });

router.get('/', getMatches);
router.get('/:id', getMatchById);
router.get('/:id/balls', getMatchBalls);

router.post('/:id/predictions', authenticate, createPrediction);
router.get('/:id/predictions/me', authenticate, getMyPredictions);
router.get('/:id/leaderboard', getLeaderboard);

router.get('/:id/chat', getChatMessages);
router.post('/:id/chat', authenticate, chatRateLimiter, postChatMessage);

router.post('/:id/ask', askMatch);
router.post('/:id/sync', authenticate, requireRole('admin'), syncMatchEndpoint);

module.exports = router;
