const { Server } = require('socket.io');
const Ball = require('../models/Ball');
const Match = require('../models/Match');

let ioInstance = null;

// Tracks sockets currently replaying historical balls so live events
// arriving mid-replay are buffered and deduplicated before joining the room.
const replayingSockets = new Map(); // matchId -> Set<socket>

function getAllowedOrigins() {
  return [
    ...(process.env.CLIENT_URL || '')
      .split(',')
      .map((u) => u.trim().replace(/\/+$/, ''))
      .filter(Boolean),
    'https://krikbuzzzz.netlify.app',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ];
}

function formatBallEvent(ball, match = null) {
  return {
    type: 'ball',
    seq: ball.seq,
    matchId: ball.matchId,
    ball,
    match: match || {
      matchId: ball.matchId,
      innings: ball.innings,
      runs: ball.scoreSnapshot?.runs ?? 0,
      wickets: ball.scoreSnapshot?.wickets ?? 0,
      overs: ball.scoreSnapshot?.overs ?? '0.0',
      runRate: ball.scoreSnapshot?.runRate ?? 0,
      legalBalls: ball.scoreSnapshot?.legalBalls ?? 0,
      currentSeq: ball.seq,
    },
  };
}

function initSocketServer(httpServer) {
  const allowedOrigins = getAllowedOrigins();

  ioInstance = new Server(httpServer, {
    path: '/ws',
    cors: {
      origin: (origin, callback) => {
        const normalized = origin ? origin.replace(/\/+$/, '') : '';
        if (!origin || allowedOrigins.includes(normalized) || process.env.NODE_ENV !== 'production') {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  ioInstance.on('connection', async (socket) => {
    const rawMatchId = socket.handshake.query?.matchId;
    const matchId = typeof rawMatchId === 'string' && rawMatchId.trim() ? rawMatchId.trim() : 'demo';

    const rawSince = socket.handshake.query?.since;
    const hasSince = rawSince !== undefined && rawSince !== null && rawSince !== '';
    const sinceSeq = hasSince ? Math.max(0, parseInt(rawSince, 10) || 0) : null;

    socket.data.matchId = matchId;
    socket.data.lastSentSeq = sinceSeq ?? 0;
    socket.data.pendingLiveEvents = [];

    if (!replayingSockets.has(matchId)) {
      replayingSockets.set(matchId, new Set());
    }
    replayingSockets.get(matchId).add(socket);

    try {
      const match = await Match.findOne({ matchId }).lean();
      if (match) {
        socket.emit('match:state', { type: 'match_state', match });
      }

      let missedBalls = [];
      if (sinceSeq !== null) {
        missedBalls = await Ball.find({ matchId, seq: { $gt: sinceSeq } })
          .sort({ seq: 1 })
          .lean();
      } else {
        const recent = await Ball.find({ matchId })
          .sort({ seq: -1 })
          .limit(30)
          .lean();
        missedBalls = recent.reverse();
      }

      for (const ball of missedBalls) {
        if (ball.seq > socket.data.lastSentSeq) {
          socket.emit('ball', formatBallEvent(ball, match));
          socket.data.lastSentSeq = ball.seq;
        }
      }

      // Flush any live events that arrived while MongoDB query was in flight
      const pending = socket.data.pendingLiveEvents.sort((a, b) => a.seq - b.seq);
      for (const evt of pending) {
        if (evt.seq > socket.data.lastSentSeq) {
          socket.emit('ball', evt);
          socket.data.lastSentSeq = evt.seq;
        }
      }
      socket.data.pendingLiveEvents = [];

      // Synchronously transition from replaying to live room membership
      replayingSockets.get(matchId)?.delete(socket);
      socket.join(`match:${matchId}`);
      socket.emit('replay:complete', { lastSeq: socket.data.lastSentSeq });
    } catch (err) {
      replayingSockets.get(matchId)?.delete(socket);
      socket.join(`match:${matchId}`);
    }

    socket.on('disconnect', () => {
      replayingSockets.get(matchId)?.delete(socket);
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

/**
 * Broadcasts a new ball event to all viewers of a match.
 * Buffers for any sockets currently mid-replay so historical balls
 * always arrive before live events without duplicates or gaps.
 */
function broadcastBall(matchId, ball, match) {
  if (!ioInstance) return;
  const payload = formatBallEvent(ball, match);

  // Buffer for replaying sockets
  const replaying = replayingSockets.get(matchId);
  if (replaying && replaying.size > 0) {
    for (const sock of replaying) {
      sock.data.pendingLiveEvents.push(payload);
    }
  }

  // Emit to live room
  ioInstance.to(`match:${matchId}`).emit('ball', payload);
}

function broadcastCommentaryUpdate(matchId, seq, commentary) {
  if (!ioInstance) return;
  ioInstance.to(`match:${matchId}`).emit('ball:commentary', {
    type: 'ball_commentary',
    matchId,
    seq,
    commentary,
  });
}

function broadcastChatMessage(matchId, message) {
  if (!ioInstance) return;
  ioInstance.to(`match:${matchId}`).emit('chat:message', {
    type: 'chat_message',
    matchId,
    message,
  });
}

function broadcastLeaderboardUpdate(matchId, leaderboard, overInfo) {
  if (!ioInstance) return;
  ioInstance.to(`match:${matchId}`).emit('leaderboard:update', {
    type: 'leaderboard_update',
    matchId,
    overInfo,
    leaderboard,
  });
}

module.exports = {
  initSocketServer,
  getIO,
  broadcastBall,
  broadcastCommentaryUpdate,
  broadcastChatMessage,
  broadcastLeaderboardUpdate,
};
