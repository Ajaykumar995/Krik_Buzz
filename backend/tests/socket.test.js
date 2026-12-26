const http = require('http');
const { io: Client } = require('socket.io-client');
const app = require('../app');
const Match = require('../models/Match');
const Ball = require('../models/Ball');
const { initSocketServer, broadcastBall } = require('../sockets/socketHandler');
const { setupTestDB, teardownTestDB, clearCollections } = require('./setup');

let httpServer;
let port;

beforeAll(async () => {
  await setupTestDB();
  httpServer = http.createServer(app);
  initSocketServer(httpServer);
  await new Promise((resolve) => {
    httpServer.listen(0, () => {
      port = httpServer.address().port;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise((resolve) => httpServer.close(resolve));
  await teardownTestDB();
});

beforeEach(async () => {
  await clearCollections();
});

function connectSocket(matchId, since) {
  const query = { matchId };
  if (since !== undefined) query.since = String(since);
  return Client(`http://127.0.0.1:${port}`, {
    path: '/ws',
    query,
    transports: ['websocket'],
    forceNew: true,
  });
}

async function emitBall(matchId, seq, label, runs) {
  const doc = await Ball.create({
    matchId,
    seq,
    innings: 1,
    over: 0,
    ballInOver: seq,
    batsman: 'Josh Philippe',
    bowler: 'Michael Neser',
    runs,
    batRuns: runs,
    extraRuns: 0,
    isLegal: true,
    isWicket: false,
    label,
    scoreSnapshot: { runs, wickets: 0, overs: `0.${seq}`, runRate: 6, legalBalls: seq },
  });
  const plain = doc.toObject();
  broadcastBall(matchId, plain, { matchId, currentSeq: seq, runs, wickets: 0, overs: `0.${seq}`, runRate: 6, legalBalls: seq });
  return plain;
}

describe('WebSocket Broadcast & Reconnection Replay (M3)', () => {
  test('Broadcasts live balls with type="ball" and increasing seq, and replays missed balls on reconnect without duplicates', async () => {
    await Match.create({
      matchId: '70808',
      source: 'sportmonks',
      category: 'live',
      title: 'Sydney Sixers vs Brisbane Heat',
      teamA: { name: 'Sydney Sixers', shortName: 'SS' },
      teamB: { name: 'Brisbane Heat', shortName: 'BH' },
      isLive: true,
    });

    const receivedFirst = [];
    const client1 = connectSocket('70808', 0);

    await new Promise((resolve) => client1.on('replay:complete', resolve));
    client1.on('ball', (evt) => receivedFirst.push(evt));

    await emitBall('70808', 1, '1', 1);
    await emitBall('70808', 2, '4', 4);
    await new Promise((r) => setTimeout(r, 150));

    expect(receivedFirst.length).toBe(2);
    expect(receivedFirst[0].type).toBe('ball');
    expect(receivedFirst[0].seq).toBe(1);
    expect(receivedFirst[1].seq).toBe(2);

    client1.disconnect();

    // Balls 3, 4, 5 while offline
    await emitBall('70808', 3, '2', 2);
    await emitBall('70808', 4, '6', 6);
    await emitBall('70808', 5, '0', 0);

    const replayed = [];
    const client2 = connectSocket('70808', 2);
    client2.on('ball', (evt) => replayed.push(evt));
    await new Promise((resolve) => client2.on('replay:complete', resolve));

    await emitBall('70808', 6, '1', 1);
    await new Promise((r) => setTimeout(r, 150));

    expect(replayed.map((e) => e.seq)).toEqual([3, 4, 5, 6]);
    expect(replayed.every((e) => e.type === 'ball')).toBe(true);

    client2.disconnect();
  });

  test('Fans out live ball events to 50 concurrent clients within 1 second', async () => {
    await Match.create({
      matchId: '70808',
      source: 'sportmonks',
      category: 'live',
      title: 'Sydney Sixers vs Brisbane Heat',
      teamA: { name: 'Sydney Sixers', shortName: 'SS' },
      teamB: { name: 'Brisbane Heat', shortName: 'BH' },
      isLive: true,
    });

    const CLIENT_COUNT = 50;
    const clients = [];
    const received = new Array(CLIENT_COUNT).fill(0);

    await Promise.all(
      Array.from({ length: CLIENT_COUNT }, (_, idx) => {
        const sock = connectSocket('70808', 0);
        clients.push(sock);
        return new Promise((resolve) => {
          sock.on('replay:complete', resolve);
        });
      })
    );

    const deliveryPromise = Promise.all(
      clients.map(
        (sock, idx) =>
          new Promise((resolve) => {
            sock.on('ball', (evt) => {
              if (evt.seq === 1) {
                received[idx] = evt.seq;
                resolve();
              }
            });
          })
      )
    );

    const startMs = Date.now();
    await emitBall('70808', 1, '6', 6);
    await deliveryPromise;
    const elapsedMs = Date.now() - startMs;

    expect(received.every((seq) => seq === 1)).toBe(true);
    expect(elapsedMs).toBeLessThan(1000);

    clients.forEach((s) => s.disconnect());
  });
});
