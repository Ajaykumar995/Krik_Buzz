const Match = require('../models/Match');
const Ball = require('../models/Ball');

async function getAllMatchesSummary() {
  const matches = await Match.find({ source: 'sportmonks' })
    .select('matchId category title leagueName matchStatusText note startingAt runs wickets overs teamA.name teamB.name inningsList')
    .lean();

  return {
    live: matches.filter((m) => m.category === 'live').map((m) => ({
      matchId: m.matchId,
      title: m.title,
      league: m.leagueName,
      status: m.matchStatusText,
      score: `${m.runs}/${m.wickets} (${m.overs} ov)`,
      note: m.note,
      innings: m.inningsList,
    })),
    upcoming: matches.filter((m) => m.category === 'upcoming').slice(0, 6).map((m) => ({
      matchId: m.matchId,
      title: m.title,
      league: m.leagueName,
      startingAt: m.startingAt,
    })),
    recent: matches.filter((m) => m.category === 'recent').slice(0, 6).map((m) => ({
      matchId: m.matchId,
      title: m.title,
      league: m.leagueName,
      note: m.note,
      innings: m.inningsList,
    })),
  };
}

/**
 * Computes verified, factual statistics directly from MongoDB Match and Ball records.
 */
async function getVerifiedMatchFacts(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) {
    return null;
  }

  const balls = await Ball.find({ matchId, innings: match.innings })
    .sort({ seq: 1 })
    .lean();

  // If Sportmonks provided authoritative battingStats / bowlingStats, prefer them
  if (match.source === 'sportmonks' && (match.battingStats?.length > 0 || match.bowlingStats?.length > 0)) {
    const batters = (match.battingStats || [])
      .map((b) => ({
        name: b.name,
        runs: b.runs,
        balls: b.balls,
        fours: b.fours,
        sixes: b.sixes,
        strikeRate: b.strikeRate,
        out: b.isOut,
        active: b.active,
        scoreboard: b.scoreboard,
      }))
      .sort((a, b) => b.runs - a.runs || a.balls - b.balls);

    const bowlers = (match.bowlingStats || [])
      .map((bw) => ({
        name: bw.name,
        overs: String(bw.overs),
        runsConceded: bw.runs,
        wickets: bw.wickets,
        economy: bw.economy,
        scoreboard: bw.scoreboard,
      }))
      .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);

    const fours = batters.reduce((s, b) => s + (b.fours || 0), 0);
    const sixes = batters.reduce((s, b) => s + (b.sixes || 0), 0);
    const allMatchesSummary = await getAllMatchesSummary();

    return {
      matchId: match.matchId,
      source: match.source,
      title: match.title,
      leagueName: match.leagueName,
      venue: match.venue,
      toss: match.toss,
      note: match.note,
      status: match.status,
      matchStatusText: match.matchStatusText,
      innings: match.innings,
      battingTeam: match.battingTeam,
      bowlingTeam: match.bowlingTeam,
      runs: match.runs,
      wickets: match.wickets,
      overs: match.overs,
      runRate: match.runRate,
      target: match.target,
      inningsList: match.inningsList || [],
      striker: match.striker,
      nonStriker: match.nonStriker,
      currentBowler: match.currentBowler,
      totalBallsRecorded: balls.length || match.legalBalls,
      topScorer: batters[0] || null,
      topBowler: bowlers[0] || null,
      batters,
      bowlers,
      lineup: match.lineup || [],
      allMatchesSummary,
      lastUpdatedAt: match.lastUpdatedAt,
      boundaries: {
        fours,
        sixes,
        total: fours + sixes,
      },
    };
  }

  const batterMap = new Map();
  const bowlerMap = new Map();
  let fours = 0;
  let sixes = 0;
  let extras = 0;
  const recentWickets = [];

  for (const ball of balls) {
    if (!batterMap.has(ball.batsman)) {
      batterMap.set(ball.batsman, { name: ball.batsman, runs: 0, balls: 0, fours: 0, sixes: 0, out: false });
    }
    const bat = batterMap.get(ball.batsman);
    bat.runs += ball.batRuns || 0;
    if (ball.extraType !== 'wide') {
      bat.balls += 1;
    }
    if (ball.boundaryType === '4') {
      bat.fours += 1;
      fours += 1;
    } else if (ball.boundaryType === '6') {
      bat.sixes += 1;
      sixes += 1;
    }
    if (ball.isWicket && ball.dismissedPlayer) {
      if (!batterMap.has(ball.dismissedPlayer)) {
        batterMap.set(ball.dismissedPlayer, { name: ball.dismissedPlayer, runs: 0, balls: 0, fours: 0, sixes: 0, out: true });
      }
      batterMap.get(ball.dismissedPlayer).out = true;
      recentWickets.push({
        player: ball.dismissedPlayer,
        wicketType: ball.wicketType,
        bowler: ball.bowler,
        over: `${ball.over}.${ball.ballInOver}`,
      });
    }

    extras += ball.extraRuns || 0;

    if (!bowlerMap.has(ball.bowler)) {
      bowlerMap.set(ball.bowler, { name: ball.bowler, legalBalls: 0, runsConceded: 0, wickets: 0 });
    }
    const bowl = bowlerMap.get(ball.bowler);
    if (ball.isLegal) {
      bowl.legalBalls += 1;
    }
    if (ball.extraType !== 'bye' && ball.extraType !== 'legbye') {
      bowl.runsConceded += ball.runs || 0;
    }
    if (ball.isWicket && ball.wicketType !== 'runout') {
      bowl.wickets += 1;
    }
  }

  const batters = Array.from(batterMap.values()).sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  const bowlers = Array.from(bowlerMap.values())
    .map((b) => ({
      ...b,
      overs: `${Math.floor(b.legalBalls / 6)}.${b.legalBalls % 6}`,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);

  const allMatchesSummary = await getAllMatchesSummary();

  return {
    matchId: match.matchId,
    source: match.source,
    title: match.title,
    leagueName: match.leagueName,
    venue: match.venue,
    toss: match.toss,
    note: match.note,
    status: match.status,
    matchStatusText: match.matchStatusText,
    innings: match.innings,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    runs: match.runs,
    wickets: match.wickets,
    overs: match.overs,
    runRate: match.runRate,
    target: match.target,
    inningsList: match.inningsList || [],
    striker: match.striker,
    nonStriker: match.nonStriker,
    currentBowler: match.currentBowler,
    totalBallsRecorded: balls.length,
    topScorer: batters[0] || null,
    topBowler: bowlers[0] || null,
    batters,
    bowlers,
    lineup: match.lineup || [],
    allMatchesSummary,
    lastUpdatedAt: match.lastUpdatedAt,
    boundaries: {
      fours,
      sixes,
      total: fours + sixes,
    },
    extras,
    recentWickets: recentWickets.slice(-5),
  };
}

module.exports = { getVerifiedMatchFacts };
