const request = require('supertest');
const app = require('../app');
const Match = require('../models/Match');
const Ball = require('../models/Ball');
const sportmonksService = require('../services/sportmonksService');
const { syncLiveMatches, mapFixtureToMatchData } = require('../services/realMatchSyncService');
const { getVerifiedMatchFacts } = require('../services/matchStatsService');
const { setupTestDB, teardownTestDB, clearCollections } = require('./setup');

beforeAll(async () => {
  await setupTestDB();
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearCollections();
  jest.restoreAllMocks();
});

const SAMPLE_FIXTURE = {
  id: 70808,
  status: '2nd Innings',
  live: true,
  note: 'Target 170 runs',
  toss_won_team_id: 53,
  elected: 'batting',
  type: 'T20',
  localteam: { id: 53, name: 'Sydney Sixers', code: 'SS', image_path: 'https://cdn.example/ss.png' },
  visitorteam: { id: 48, name: 'Brisbane Heat', code: 'BH', image_path: 'https://cdn.example/bh.png' },
  league: { name: 'Big Bash League', image_path: 'https://cdn.example/bbl.png' },
  venue: { name: 'Sydney Cricket Ground', city: 'Sydney' },
  tosswon: { name: 'Sydney Sixers' },
  runs: [
    { inning: 1, team_id: 53, score: 169, wickets: 7, overs: 20 },
    { inning: 2, team_id: 48, score: 80, wickets: 3, overs: 12.2 },
  ],
  batting: [
    {
      player_id: 10101,
      team_id: 53,
      scoreboard: 'S1',
      score: 45,
      ball: 30,
      four_x: 5,
      six_x: 1,
      rate: 150,
      active: false,
      wicket_id: 54,
      batsman: { fullname: 'Oliver Davies' },
    },
  ],
  bowling: [
    {
      player_id: 968,
      team_id: 48,
      scoreboard: 'S1',
      overs: 4,
      medians: 0,
      runs: 32,
      wickets: 2,
      wide: 1,
      noball: 0,
      rate: 8,
      active: false,
      bowler: { fullname: 'Gurinder Sandhu' },
    },
  ],
  balls: [
    {
      id: 12099355,
      scoreboard: 'S1',
      ball: 0.1,
      batsman: { fullname: 'Oliver Davies' },
      bowler: { fullname: 'Gurinder Sandhu' },
      score: { name: 'No Run', runs: 0, four: false, six: false, bye: 0, leg_bye: 0, noball: 0, noball_runs: 0, is_wicket: false, ball: true },
    },
    {
      id: 12099356,
      scoreboard: 'S1',
      ball: 0.2,
      batsman: { fullname: 'Oliver Davies' },
      bowler: { fullname: 'Gurinder Sandhu' },
      score: { name: 'Four', runs: 4, four: true, six: false, bye: 0, leg_bye: 0, noball: 0, noball_runs: 0, is_wicket: false, ball: true },
    },
  ],
};

describe('Sportmonks Real Cricket Integration', () => {
  test('Syncs real live match, deduplicates provider balls, and preserves stale score on API failure', async () => {
    jest.spyOn(sportmonksService, 'fetchLivescores').mockResolvedValue([SAMPLE_FIXTURE]);

    await syncLiveMatches();
    await syncLiveMatches();

    const match = await Match.findOne({ matchId: '70808' }).lean();
    expect(match).toBeTruthy();
    expect(match.source).toBe('sportmonks');
    expect(match.isLive).toBe(true);
    expect(match.runs).toBe(80);
    expect(match.wickets).toBe(3);
    expect(match.overs).toBe('12.2');
    expect(match.leagueName).toBe('Big Bash League');
    expect(match.venue.name).toBe('Sydney Cricket Ground');
    expect(match.isStale).toBe(false);

    const balls = await Ball.find({ matchId: '70808' }).sort({ seq: 1 }).lean();
    expect(balls).toHaveLength(2);
    expect(balls.map((b) => b.seq)).toEqual([1, 2]);
    expect(balls[1].boundaryType).toBe('4');

    jest.spyOn(sportmonksService, 'fetchLivescores').mockRejectedValue(new Error('Rate limit'));
    await syncLiveMatches();

    const staleMatch = await Match.findOne({ matchId: '70808' }).lean();
    expect(staleMatch.runs).toBe(80);
    expect(staleMatch.wickets).toBe(3);
    expect(staleMatch.isStale).toBe(true);
    expect(staleMatch.staleReason).toBe('Rate limit');
  });

  test('Exposes only real matches on /api/matches (no demo match)', async () => {
    jest.spyOn(sportmonksService, 'fetchLivescores').mockResolvedValue([SAMPLE_FIXTURE]);
    await syncLiveMatches();

    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    const ids = res.body.matches.map((m) => m.matchId);
    expect(ids).toContain('70808');
    expect(ids).not.toContain('demo');

    const facts = await getVerifiedMatchFacts('70808');
    expect(facts.topScorer.name).toBe('Oliver Davies');
    expect(facts.topScorer.runs).toBe(45);
    expect(facts.topBowler.name).toBe('Gurinder Sandhu');
  });

  test('Correctly extracts striker, non-striker, and bowler with strike rotation on odd runs, over completion, and wickets', () => {
    const baseFixture = {
      id: 99999,
      status: '2nd Innings',
      live: true,
      localteam: { id: 1, name: 'Team A', code: 'TA' },
      visitorteam: { id: 2, name: 'Team B', code: 'TB' },
      runs: [{ inning: 2, team_id: 2, score: 50, wickets: 2, overs: 5.2 }],
      lineup: [
        { id: 10, fullname: 'Batter One' },
        { id: 20, fullname: 'Batter Two' },
        { id: 30, fullname: 'Batter Three' },
        { id: 99, fullname: 'Bowler Ace' },
      ],
      batting: [
        { player_id: 10, scoreboard: 'S2', score: 20, ball: 15, active: true, batsman: { fullname: 'Batter One' } },
        { player_id: 20, scoreboard: 'S2', score: 15, ball: 10, active: false, batsman: { fullname: 'Batter Two' } },
      ],
      bowling: [
        { player_id: 99, scoreboard: 'S2', overs: 1.2, runs: 10, wickets: 1, active: true, bowler: { fullname: 'Bowler Ace' } },
      ],
    };

    // Odd run (1 run) mid-over -> strike rotates to Batter Two
    const oddRun = mapFixtureToMatchData(
      {
        ...baseFixture,
        balls: [
          {
            id: 1, scoreboard: 'S2', ball: 5.2,
            batsman_id: 10, batsman_one_on_creeze_id: 10, batsman_two_on_creeze_id: 20, bowler_id: 99,
            score: { name: '1 Run', runs: 1, ball: true, is_wicket: false },
          },
        ],
      },
      'live',
      true
    );
    expect(oddRun.striker).toBe('Batter Two');
    expect(oddRun.nonStriker).toBe('Batter One');
    expect(oddRun.currentBowler).toBe('Bowler Ace');

    // Boundary (4 runs) on 6th ball of over -> strike rotates due to over completion
    const overEndBoundary = mapFixtureToMatchData(
      {
        ...baseFixture,
        balls: [
          {
            id: 2, scoreboard: 'S2', ball: 5.6,
            batsman_id: 10, batsman_one_on_creeze_id: 10, batsman_two_on_creeze_id: 20, bowler_id: 99,
            score: { name: 'Four', runs: 4, four: true, ball: true, is_wicket: false },
          },
        ],
      },
      'live',
      true
    );
    expect(overEndBoundary.striker).toBe('Batter Two');
    expect(overEndBoundary.nonStriker).toBe('Batter One');

    // Wicket mid-over with Batter Three confirmed active -> Batter Three is striker, Batter Two is non-striker
    const wicketConfirmed = mapFixtureToMatchData(
      {
        ...baseFixture,
        batting: [
          { player_id: 10, scoreboard: 'S2', score: 20, ball: 15, active: false, wicket_id: 54, batsman: { fullname: 'Batter One' } },
          { player_id: 20, scoreboard: 'S2', score: 15, ball: 10, active: true, batsman: { fullname: 'Batter Two' } },
          { player_id: 30, scoreboard: 'S2', score: 0, ball: 0, active: true, batsman: { fullname: 'Batter Three' } },
        ],
        balls: [
          {
            id: 3, scoreboard: 'S2', ball: 5.3,
            batsman_id: 10, batsman_one_on_creeze_id: 10, batsman_two_on_creeze_id: 20, batsmanout_id: 10, bowler_id: 99,
            score: { name: 'Wicket', runs: 0, ball: true, is_wicket: true },
          },
        ],
      },
      'live',
      true
    );
    expect(wicketConfirmed.striker).toBe('Batter Three');
    expect(wicketConfirmed.nonStriker).toBe('Batter Two');
  });
});
