const Match = require('../models/Match');
const Ball = require('../models/Ball');
const { syncSingleRealMatch } = require('../services/realMatchSyncService');
const { getVerifiedMatchFacts } = require('../services/matchStatsService');
const geminiService = require('../services/geminiService');

async function getMatches(req, res) {
  try {
    const matches = await Match.find({ source: 'sportmonks' }).lean();
    const order = { live: 0, upcoming: 1, recent: 2 };
    matches.sort((a, b) => {
      const catDiff = (order[a.category] ?? 3) - (order[b.category] ?? 3);
      if (catDiff !== 0) return catDiff;
      if (a.category === 'upcoming') {
        return new Date(a.startingAt || 0) - new Date(b.startingAt || 0);
      }
      if (a.category === 'recent') {
        return new Date(b.startingAt || 0) - new Date(a.startingAt || 0);
      }
      return 0;
    });
    return res.status(200).json({ matches });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch matches' });
  }
}

async function getMatchById(req, res) {
  try {
    const { id } = req.params;
    let match = await Match.findOne({ matchId: id, source: 'sportmonks' }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const synced = await syncSingleRealMatch(id);
    if (synced) {
      match = synced.toObject ? synced.toObject() : synced;
    }

    return res.status(200).json({ match });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch match' });
  }
}

async function getMatchBalls(req, res) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id, source: 'sportmonks' }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const rawSince = req.query.since;
    const query = { matchId: id };

    if (rawSince !== undefined && rawSince !== '') {
      const since = parseInt(rawSince, 10);
      if (Number.isNaN(since) || since < 0) {
        return res.status(400).json({ error: 'Invalid since sequence number' });
      }
      query.seq = { $gt: since };
    }

    const balls = await Ball.find(query).sort({ seq: 1 }).lean();
    return res.status(200).json({ balls });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch match balls' });
  }
}

async function askMatch(req, res) {
  try {
    const { id } = req.params;
    const { question, history } = req.body;

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Question is required' });
    }

    const facts = await getVerifiedMatchFacts(id);
    if (!facts) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const result = await geminiService.answerMatchQuestion(
      question.trim(),
      facts,
      Array.isArray(history) ? history : []
    );

    if (typeof result === 'string') {
      return res.status(200).json({ answer: result, sources: [], usedWebSearch: false });
    }
    return res.status(200).json(result);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to answer match question' });
  }
}

async function syncMatchEndpoint(req, res) {
  try {
    const { id } = req.params;
    const match = await Match.findOne({ matchId: id, source: 'sportmonks' }).lean();
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }
    const updated = await syncSingleRealMatch(id);
    return res.status(200).json({ match: updated });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to sync match' });
  }
}

module.exports = {
  getMatches,
  getMatchById,
  getMatchBalls,
  askMatch,
  syncMatchEndpoint,
};
