const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const Match = require('../models/Match');
const User = require('../models/User');
const sportmonksService = require('../services/sportmonksService');
const Ball = require('../models/Ball');
const ChatMessage = require('../models/ChatMessage');
const { resetChatRateLimiter } = require('../middleware/rateLimit');
const geminiService = require('../services/geminiService');
const { scorePredictionsForOver } = require('../services/predictionService');
const { setupTestDB, teardownTestDB, clearCollections } = require('./setup');

beforeAll(async () => {
  await setupTestDB();
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearCollections();
  resetChatRateLimiter();
  jest.restoreAllMocks();
});

async function createRealTestMatch(overrides = {}) {
  return Match.create({
    matchId: '70808',
    source: 'sportmonks',
    providerMatchId: 70808,
    category: 'live',
    title: 'Sydney Sixers vs Brisbane Heat',
    leagueName: 'Big Bash League',
    teamA: { id: 53, name: 'Sydney Sixers', shortName: 'SS' },
    teamB: { id: 48, name: 'Brisbane Heat', shortName: 'BH' },
    innings: 1,
    battingTeam: 'SS',
    bowlingTeam: 'BH',
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    currentSeq: 0,
    status: 'live',
    isLive: true,
    maxOvers: 20,
    ...overrides,
  });
}

describe('Health & Auth (M1)', () => {
  test('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('POST /api/auth/signup registers a fan and ignores frontend-supplied role', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Virat Fan',
      email: 'virat@example.com',
      password: 'password123',
      role: 'admin',
    });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user).toMatchObject({
      name: 'Virat Fan',
      email: 'virat@example.com',
      role: 'fan',
    });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  test('POST /api/auth/login authenticates valid user and rejects wrong password', async () => {
    await request(app).post('/api/auth/signup').send({
      name: 'Rohit Fan',
      email: 'rohit@example.com',
      password: 'secretPassword',
    });

    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'rohit@example.com',
      password: 'wrongPassword',
    });
    expect(badLogin.status).toBe(401);

    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'rohit@example.com',
      password: 'secretPassword',
    });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toBeTruthy();
    expect(goodLogin.body.user.email).toBe('rohit@example.com');
  });

  test('POST /api/matches/:id/sync enforces admin role server-side (401 / 403 / 200)', async () => {
    await createRealTestMatch();

    const fanRes = await request(app).post('/api/auth/signup').send({
      name: 'Regular Fan',
      email: 'fanrole@example.com',
      password: 'password123',
    });

    const unauth = await request(app).post('/api/matches/70808/sync');
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .post('/api/matches/70808/sync')
      .set('Authorization', `Bearer ${fanRes.body.token}`);
    expect(forbidden.status).toBe(403);

    const passwordHash = await bcrypt.hash('adminpass', 10);
    await User.create({
      name: 'Admin User',
      email: 'adminrole@example.com',
      passwordHash,
      role: 'admin',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'adminrole@example.com',
      password: 'adminpass',
    });

    jest.spyOn(sportmonksService, 'fetchFixtureById').mockResolvedValue(null);
    const allowed = await request(app)
      .post('/api/matches/70808/sync')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(allowed.status).toBe(200);
  });
});

describe('Real Match Ball History (M2)', () => {
  test('GET /api/matches/:id/balls?since=<seq> returns ordered deliveries after seq', async () => {
    await createRealTestMatch();
    await Ball.insertMany([
      {
        matchId: '70808', seq: 1, innings: 1, over: 0, ballInOver: 1,
        batsman: 'J. Philippe', bowler: 'M. Neser', runs: 4, batRuns: 4, extraRuns: 0,
        isLegal: true, isWicket: false, isBoundary: true, boundaryType: '4', label: '4',
        scoreSnapshot: { runs: 4, wickets: 0, overs: '0.1', runRate: 24, legalBalls: 1 },
      },
      {
        matchId: '70808', seq: 2, innings: 1, over: 0, ballInOver: 2,
        batsman: 'J. Philippe', bowler: 'M. Neser', runs: 1, batRuns: 1, extraRuns: 0,
        isLegal: true, isWicket: false, isBoundary: false, boundaryType: 'none', label: '1',
        scoreSnapshot: { runs: 5, wickets: 0, overs: '0.2', runRate: 15, legalBalls: 2 },
      },
      {
        matchId: '70808', seq: 3, innings: 1, over: 0, ballInOver: 3,
        batsman: 'J. Vince', bowler: 'M. Neser', runs: 6, batRuns: 6, extraRuns: 0,
        isLegal: true, isWicket: false, isBoundary: true, boundaryType: '6', label: '6',
        scoreSnapshot: { runs: 11, wickets: 0, overs: '0.3', runRate: 22, legalBalls: 3 },
      },
    ]);

    const historyRes = await request(app).get('/api/matches/70808/balls?since=1');
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.balls.map((b) => b.seq)).toEqual([2, 3]);
  });
});

describe('Predictions & Leaderboard (M4)', () => {
  test('Prevents duplicate predictions, locks started overs, and scores 10/3/0 pts with accuracy and ranking', async () => {
    await createRealTestMatch();

    const u1 = await request(app).post('/api/auth/signup').send({
      name: 'User One', email: 'u1@example.com', password: 'password123',
    });
    const u2 = await request(app).post('/api/auth/signup').send({
      name: 'User Two', email: 'u2@example.com', password: 'password123',
    });
    const u3 = await request(app).post('/api/auth/signup').send({
      name: 'User Three', email: 'u3@example.com', password: 'password123',
    });

    const p1 = await request(app)
      .post('/api/matches/70808/predictions')
      .set('Authorization', `Bearer ${u1.body.token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(p1.status).toBe(201);

    const dup = await request(app)
      .post('/api/matches/70808/predictions')
      .set('Authorization', `Bearer ${u1.body.token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });
    expect(dup.status).toBe(409);

    await request(app)
      .post('/api/matches/70808/predictions')
      .set('Authorization', `Bearer ${u2.body.token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' });

    await request(app)
      .post('/api/matches/70808/predictions')
      .set('Authorization', `Bearer ${u3.body.token}`)
      .send({ innings: 1, over: 0, bucket: '11+' });

    // Record 1st ball of over 0
    await Ball.create({
      matchId: '70808', seq: 1, innings: 1, over: 0, ballInOver: 1,
      batsman: 'J. Philippe', bowler: 'M. Neser', runs: 1, batRuns: 1, extraRuns: 0,
      isLegal: true, isWicket: false, label: '1',
      scoreSnapshot: { runs: 1, wickets: 0, overs: '0.1', runRate: 6, legalBalls: 1 },
    });

    // Late prediction for over 0 must be rejected
    const lateUser = await request(app).post('/api/auth/signup').send({
      name: 'Late User', email: 'late@example.com', password: 'password123',
    });
    const latePred = await request(app)
      .post('/api/matches/70808/predictions')
      .set('Authorization', `Bearer ${lateUser.body.token}`)
      .send({ innings: 1, over: 0, bucket: '6-10' });
    expect(latePred.status).toBe(400);

    // Complete over 0: 1 + 4 + 1 + 1 + 0 + 0 = 7 runs -> bucket '6-10'
    await Ball.insertMany([
      { matchId: '70808', seq: 2, innings: 1, over: 0, ballInOver: 2, batsman: 'J. Vince', bowler: 'M. Neser', runs: 4, batRuns: 4, extraRuns: 0, isLegal: true, isWicket: false, label: '4', scoreSnapshot: { runs: 5, wickets: 0, overs: '0.2', runRate: 15, legalBalls: 2 } },
      { matchId: '70808', seq: 3, innings: 1, over: 0, ballInOver: 3, batsman: 'J. Vince', bowler: 'M. Neser', runs: 1, batRuns: 1, extraRuns: 0, isLegal: true, isWicket: false, label: '1', scoreSnapshot: { runs: 6, wickets: 0, overs: '0.3', runRate: 12, legalBalls: 3 } },
      { matchId: '70808', seq: 4, innings: 1, over: 0, ballInOver: 4, batsman: 'J. Philippe', bowler: 'M. Neser', runs: 1, batRuns: 1, extraRuns: 0, isLegal: true, isWicket: false, label: '1', scoreSnapshot: { runs: 7, wickets: 0, overs: '0.4', runRate: 10.5, legalBalls: 4 } },
      { matchId: '70808', seq: 5, innings: 1, over: 0, ballInOver: 5, batsman: 'J. Vince', bowler: 'M. Neser', runs: 0, batRuns: 0, extraRuns: 0, isLegal: true, isWicket: false, label: '0', scoreSnapshot: { runs: 7, wickets: 0, overs: '0.5', runRate: 8.4, legalBalls: 5 } },
      { matchId: '70808', seq: 6, innings: 1, over: 0, ballInOver: 6, batsman: 'J. Vince', bowler: 'M. Neser', runs: 0, batRuns: 0, extraRuns: 0, isLegal: true, isWicket: false, label: '0', scoreSnapshot: { runs: 7, wickets: 0, overs: '1.0', runRate: 7, legalBalls: 6 } },
    ]);

    await scorePredictionsForOver('70808', 1, 0);

    const lbRes = await request(app).get('/api/matches/70808/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard).toHaveLength(3);
    expect(lbRes.body.leaderboard[0]).toMatchObject({
      rank: 1,
      userName: 'User One',
      totalPoints: 10,
      correctPredictions: 1,
      accuracy: 100,
    });

    const byName = Object.fromEntries(lbRes.body.leaderboard.map((r) => [r.userName, r.totalPoints]));
    expect(byName['User One']).toBe(10);
    expect(byName['User Two']).toBe(3);
    expect(byName['User Three']).toBe(3);
  });
});

describe('Fan Chat, Rate Limiting & AI Moderation (M5)', () => {
  test('Enforces 5 messages / 10s rate limit and AI moderation (422 & fail-closed 503)', async () => {
    await createRealTestMatch();
    const userRes = await request(app).post('/api/auth/signup').send({
      name: 'Chat Fan', email: 'chat@example.com', password: 'password123',
    });
    const token = userRes.body.token;

    jest.spyOn(geminiService, 'moderateChatMessage').mockImplementation(async (text) => {
      if (text.includes('abusive')) {
        return { allowed: false, reason: 'Abusive language detected' };
      }
      if (text.includes('outage')) {
        return { allowed: false, serviceUnavailable: true, reason: 'Moderation service unavailable' };
      }
      return { allowed: true };
    });

    const badRes = await request(app)
      .post('/api/matches/70808/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'This is abusive content' });
    expect(badRes.status).toBe(422);
    expect(await ChatMessage.countDocuments({ matchId: '70808' })).toBe(0);

    const outageRes = await request(app)
      .post('/api/matches/70808/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Simulate outage' });
    expect(outageRes.status).toBe(503);
    expect(await ChatMessage.countDocuments({ matchId: '70808' })).toBe(0);

    resetChatRateLimiter();

    for (let i = 1; i <= 5; i += 1) {
      const okRes = await request(app)
        .post('/api/matches/70808/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Great shot! Message ${i}` });
      expect(okRes.status).toBe(201);
    }
    expect(await ChatMessage.countDocuments({ matchId: '70808' })).toBe(5);

    const rateLimited = await request(app)
      .post('/api/matches/70808/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Message 6' });
    expect(rateLimited.status).toBe(429);
  });
});

describe('Ask the Match AI Grounding (M6)', () => {
  test('Supplies verified MongoDB stats to AI and returns grounded { answer }', async () => {
    await createRealTestMatch({
      runs: 10,
      overs: '0.2',
      legalBalls: 2,
      battingStats: [
        { name: 'Josh Philippe', runs: 10, balls: 2, fours: 1, sixes: 1, strikeRate: 500, active: true, isOut: false },
      ],
    });

    const spy = jest.spyOn(geminiService, 'answerMatchQuestion').mockImplementation(async (q, facts) => {
      return `${facts.topScorer.name} leads with ${facts.topScorer.runs} runs; boundaries: ${facts.boundaries.total}.`;
    });

    const askRes = await request(app)
      .post('/api/matches/70808/ask')
      .send({ question: 'Who is the top scorer?' });

    expect(askRes.status).toBe(200);
    expect(askRes.body.answer).toContain('Josh Philippe');
    expect(askRes.body.answer).toContain('10 runs');
    expect(askRes.body.answer).toContain('boundaries: 2');
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
