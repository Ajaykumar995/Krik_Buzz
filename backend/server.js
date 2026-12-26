require('dotenv').config();
const http = require('http');
const app = require('./app');
const { connectDB } = require('./config/db');
const { initSocketServer } = require('./sockets/socketHandler');
const { startRealMatchSync, stopRealMatchSync } = require('./services/realMatchSyncService');
const Match = require('./models/Match');
const Ball = require('./models/Ball');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await connectDB();
    console.log('Connected to MongoDB');

    // Remove any legacy demo/simulated data so only real cricket matches are served
    await Promise.all([
      Match.deleteMany({ $or: [{ source: 'demo' }, { matchId: 'demo' }] }),
      Ball.deleteMany({ matchId: 'demo' }),
    ]);

    const httpServer = http.createServer(app);
    initSocketServer(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`Krikbuzz Live backend listening on port ${PORT}`);
    });

    startRealMatchSync(15000);
    console.log('Sportmonks real match sync started (15s interval)');

    const shutdown = () => {
      stopRealMatchSync();
      httpServer.close(() => {
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
