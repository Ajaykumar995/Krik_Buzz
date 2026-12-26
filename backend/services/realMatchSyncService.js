const Match = require('../models/Match');
const Ball = require('../models/Ball');
const sportmonksService = require('./sportmonksService');
const { calculateRunRate } = require('../utils/cricketMath');
const {
  broadcastBall,
  broadcastCommentaryUpdate,
  broadcastLeaderboardUpdate,
  getIO,
} = require('../sockets/socketHandler');
const {
  scorePredictionsForOver,
  scoreCompletedOversForMatch,
  getMatchLeaderboard,
} = require('./predictionService');
const { generateBallCommentary } = require('./geminiService');

let syncInterval = null;

function parseOversToLegalBalls(oversVal) {
  if (oversVal === null || oversVal === undefined) return 0;
  const parts = String(oversVal).split('.');
  const whole = parseInt(parts[0], 10) || 0;
  const sub = parseInt(parts[1], 10) || 0;
  return whole * 6 + Math.min(sub, 5);
}

function formatOversDecimal(oversVal) {
  if (oversVal === null || oversVal === undefined) return '0.0';
  const parts = String(oversVal).split('.');
  const whole = parseInt(parts[0], 10) || 0;
  const sub = parseInt(parts[1], 10) || 0;
  return `${whole}.${sub}`;
}

function isProviderStatusLive(fixture, fromLivescores = false) {
  const status = (fixture.status || '').trim();
  const nonLiveStatuses = ['NS', 'Finished', 'Aban.', 'Cancl.', 'Postp.'];
  if (nonLiveStatuses.includes(status)) return false;
  if (fromLivescores) return true;
  return Boolean(status);
}

function mapFixtureToMatchData(fixture, category, fromLivescores = false) {
  const local = fixture.localteam || { id: null, name: 'Team A', code: 'TMA', image_path: '' };
  const visitor = fixture.visitorteam || { id: null, name: 'Team B', code: 'TMB', image_path: '' };
  const runsArr = Array.isArray(fixture.runs)
    ? [...fixture.runs].sort((a, b) => (a.inning || 1) - (b.inning || 1))
    : [];

  const inningsList = runsArr.map((r) => {
    const team = r.team_id === local.id ? local : visitor;
    return {
      inning: r.inning || 1,
      teamId: r.team_id || null,
      teamName: team.name,
      teamShortName: team.code || team.name,
      score: r.score || 0,
      wickets: r.wickets || 0,
      overs: formatOversDecimal(r.overs),
    };
  });

  const latestRun = runsArr[runsArr.length - 1] || null;
  const firstRun = runsArr[0] || null;

  let battingTeam = local.code || local.name;
  let bowlingTeam = visitor.code || visitor.name;
  if (latestRun) {
    const isLocalBatting = latestRun.team_id === local.id;
    battingTeam = isLocalBatting ? local.code || local.name : visitor.code || visitor.name;
    bowlingTeam = isLocalBatting ? visitor.code || visitor.name : local.code || local.name;
  }

  const legalBalls = latestRun ? parseOversToLegalBalls(latestRun.overs) : 0;
  const totalRuns = latestRun ? latestRun.score || 0 : 0;
  const wickets = latestRun ? latestRun.wickets || 0 : 0;
  const oversStr = latestRun ? formatOversDecimal(latestRun.overs) : '0.0';
  const runRate = calculateRunRate(totalRuns, legalBalls);

  const battingStats = Array.isArray(fixture.batting)
    ? fixture.batting.map((b) => ({
        playerId: b.player_id || null,
        name: b.batsman?.fullname || `Player ${b.player_id}`,
        teamId: b.team_id || null,
        scoreboard: b.scoreboard || 'S1',
        runs: b.score || 0,
        balls: b.ball || 0,
        fours: b.four_x || 0,
        sixes: b.six_x || 0,
        strikeRate: Number(b.rate || 0),
        active: Boolean(b.active),
        isOut: Boolean(b.wicket_id || b.batsmanout_id),
      }))
    : [];

  const bowlingStats = Array.isArray(fixture.bowling)
    ? fixture.bowling.map((bw) => ({
        playerId: bw.player_id || null,
        name: bw.bowler?.fullname || `Bowler ${bw.player_id}`,
        teamId: bw.team_id || null,
        scoreboard: bw.scoreboard || 'S1',
        overs: Number(bw.overs || 0),
        maidens: Number(bw.medians || 0),
        runs: Number(bw.runs || 0),
        wickets: Number(bw.wickets || 0),
        wides: Number(bw.wide || 0),
        noballs: Number(bw.noball || 0),
        economy: Number(bw.rate || 0),
        active: Boolean(bw.active),
      }))
    : [];

  const currentScoreboard = `S${latestRun?.inning || 1}`;
  const currentInningsBatters = battingStats.filter(
    (b) => b.scoreboard === currentScoreboard
  );
  const currentInningsBowlers = bowlingStats.filter(
    (bw) => bw.scoreboard === currentScoreboard
  );

  // Build playerId -> fullname map from lineup, batting, bowling, and balls
  const playerNameById = new Map();
  for (const p of fixture.lineup || []) {
    if (p.id && (p.fullname || p.firstname)) {
      playerNameById.set(
        p.id,
        p.fullname || `${p.firstname || ''} ${p.lastname || ''}`.trim()
      );
    }
  }
  for (const b of fixture.batting || []) {
    if (b.player_id && b.batsman?.fullname) {
      playerNameById.set(b.player_id, b.batsman.fullname);
    }
  }
  for (const bw of fixture.bowling || []) {
    if (bw.player_id && bw.bowler?.fullname) {
      playerNameById.set(bw.player_id, bw.bowler.fullname);
    }
  }
  for (const bl of fixture.balls || []) {
    if (bl.batsman_id && bl.batsman?.fullname) {
      playerNameById.set(bl.batsman_id, bl.batsman.fullname);
    }
    if (bl.bowler_id && bl.bowler?.fullname) {
      playerNameById.set(bl.bowler_id, bl.bowler.fullname);
    }
  }

  const activeBatters = currentInningsBatters.filter((b) => b.active && !b.isOut);
  const activeBowler =
    currentInningsBowlers.find((bw) => bw.active) ||
    bowlingStats.find((bw) => bw.active);

  const isLive = category === 'live' && isProviderStatusLive(fixture, fromLivescores);

  // Determine striker, non-striker, and bowler using confirmed crease IDs + strike rotation
  let striker = '';
  let nonStriker = '';
  let currentBowler = activeBowler?.name || '';

  if (isLive || category === 'live') {
    const currentBalls = (Array.isArray(fixture.balls) ? fixture.balls : [])
      .filter((bl) => (bl.scoreboard || 'S1') === currentScoreboard)
      .sort((a, b) => {
        if ((a.ball || 0) !== (b.ball || 0)) return (a.ball || 0) - (b.ball || 0);
        return (a.id || 0) - (b.id || 0);
      });

    const lastBall = currentBalls[currentBalls.length - 1] || null;

    if (lastBall) {
      const score = lastBall.score || {};
      const ballParts = String(lastBall.ball || '0.1').split('.');
      const ballInOver = parseInt(ballParts[1], 10) || 1;
      const scoreName = (score.name || '').toLowerCase();
      const isWide = scoreName.includes('wide') || (score.ball === false && !score.noball);
      const isNoBall = (score.noball || 0) > 0 || scoreName.includes('no ball');
      const isLegal = score.ball !== false && !isWide && !isNoBall;
      const overCompleted = isLegal && ballInOver === 6;

      if (!currentBowler && !overCompleted) {
        currentBowler =
          lastBall.bowler?.fullname || playerNameById.get(lastBall.bowler_id) || '';
      }

      const facedId = lastBall.batsman_id || null;
      const bat1Id = lastBall.batsman_one_on_creeze_id || null;
      const bat2Id = lastBall.batsman_two_on_creeze_id || null;
      const isWicket = Boolean(score.is_wicket || score.out || lastBall.batsmanout_id);

      if (isWicket) {
        const outId = lastBall.batsmanout_id || facedId;
        const survivorId =
          bat1Id && bat1Id !== outId
            ? bat1Id
            : bat2Id && bat2Id !== outId
            ? bat2Id
            : null;
        const survivorName = survivorId ? playerNameById.get(survivorId) || '' : '';

        // Look for confirmed incoming active batter who is not the survivor or out batter
        const incoming = activeBatters.find(
          (b) => b.playerId !== survivorId && b.playerId !== outId
        );
        const incomingName = incoming?.name || '';

        if (overCompleted) {
          striker = survivorName;
          nonStriker = incomingName;
        } else {
          striker = incomingName;
          nonStriker = survivorName;
        }
      } else if (facedId) {
        const otherId =
          bat1Id && bat1Id !== facedId
            ? bat1Id
            : bat2Id && bat2Id !== facedId
            ? bat2Id
            : null;

        const facedName =
          lastBall.batsman?.fullname || playerNameById.get(facedId) || '';
        const otherName = otherId ? playerNameById.get(otherId) || '' : '';

        const totalRuns = score.runs || 0;
        let oddRuns = false;
        if (isWide) {
          oddRuns = Math.max(0, totalRuns - 1) % 2 === 1;
        } else {
          oddRuns = totalRuns % 2 === 1;
        }

        const shouldSwap = oddRuns !== overCompleted; // oddRuns XOR overCompleted
        striker = shouldSwap ? otherName : facedName;
        nonStriker = shouldSwap ? facedName : otherName;
      }
    }

    // Fallback or fill missing slot from confirmed activeBatters
    if (!striker && activeBatters[0]?.name) {
      striker = activeBatters[0].name;
    }
    if (!nonStriker) {
      const secondActive = activeBatters.find((b) => b.name !== striker);
      if (secondActive?.name) {
        nonStriker = secondActive.name;
      }
    }
  }

  const lineup = Array.isArray(fixture.lineup)
    ? fixture.lineup.map((p) => {
        const teamId = p.lineup?.team_id || null;
        const teamShortName =
          teamId === local.id
            ? local.code || local.name
            : teamId === visitor.id
            ? visitor.code || visitor.name
            : '';
        return {
          playerId: p.id || null,
          name: p.fullname || `${p.firstname || ''} ${p.lastname || ''}`.trim() || 'Player',
          teamId,
          teamShortName,
          position: p.position?.name || '',
          captain: Boolean(p.lineup?.captain),
          wicketkeeper: Boolean(p.lineup?.wicketkeeper),
          substitution: Boolean(p.lineup?.substitution),
          battingStyle: p.battingstyle || '',
          bowlingStyle: p.bowlingstyle || '',
        };
      })
    : [];

  const statusMap = {
    live: 'live',
    upcoming: 'upcoming',
    recent: 'completed',
  };

  let tossWinnerName = '';
  if (fixture.tosswon?.name) {
    tossWinnerName = fixture.tosswon.name;
  } else if (fixture.toss_won_team_id) {
    tossWinnerName =
      fixture.toss_won_team_id === local.id ? local.name : visitor.name;
  }

  return {
    matchId: String(fixture.id),
    source: 'sportmonks',
    providerMatchId: fixture.id,
    category,
    title: `${local.name} vs ${visitor.name}`,
    leagueName: fixture.league?.name || '',
    leagueLogo: fixture.league?.image_path || '',
    matchStatusText: fixture.status || '',
    note: fixture.note || '',
    startingAt: fixture.starting_at ? new Date(fixture.starting_at) : null,
    venue: {
      name: fixture.venue?.name || '',
      city: fixture.venue?.city || '',
    },
    toss: {
      winnerName: tossWinnerName,
      elected: fixture.elected || '',
    },
    teamA: {
      id: local.id || null,
      name: local.name,
      shortName: local.code || local.name,
      logo: local.image_path || '',
      players: [],
    },
    teamB: {
      id: visitor.id || null,
      name: visitor.name,
      shortName: visitor.code || visitor.name,
      logo: visitor.image_path || '',
      players: [],
    },
    innings: latestRun?.inning || 1,
    battingTeam,
    bowlingTeam,
    runs: totalRuns,
    wickets,
    legalBalls,
    overs: oversStr,
    runRate,
    status: statusMap[category] || 'live',
    isLive,
    maxOvers: fixture.type === 'ODI' ? 50 : fixture.type === 'Test' ? 90 : 20,
    striker,
    nonStriker,
    currentBowler,
    target:
      runsArr.length >= 2 && firstRun ? (firstRun.score || 0) + 1 : null,
    firstInningsSummary:
      runsArr.length >= 2 && firstRun
        ? {
            runs: firstRun.score || 0,
            wickets: firstRun.wickets || 0,
            overs: formatOversDecimal(firstRun.overs),
            battingTeam:
              firstRun.team_id === local.id
                ? local.code || local.name
                : visitor.code || visitor.name,
          }
        : { runs: null, wickets: null, overs: null, battingTeam: null },
    inningsList,
    battingStats,
    bowlingStats,
    lineup,
    lastUpdatedAt: new Date(),
    isStale: false,
    staleReason: '',
  };
}

function mapProviderBall(providerBall, matchDoc, seq) {
  const score = providerBall.score || {};
  const sbMatch = String(providerBall.scoreboard || 'S1').match(/(\d+)/);
  const innings = sbMatch ? parseInt(sbMatch[1], 10) : 1;

  const ballStr = String(providerBall.ball || '0.1');
  const [overStr, ballInOverStr] = ballStr.split('.');
  const over = parseInt(overStr, 10) || 0;
  const ballInOver = Math.max(1, parseInt(ballInOverStr, 10) || 1);

  const scoreName = (score.name || '').toLowerCase();
  let extraType = 'none';
  let isLegal = score.ball !== false;

  if (scoreName.includes('wide') || (score.ball === false && !score.noball)) {
    extraType = 'wide';
    isLegal = false;
  } else if ((score.noball || 0) > 0 || scoreName.includes('no ball')) {
    extraType = 'noball';
    isLegal = false;
  } else if ((score.bye || 0) > 0) {
    extraType = 'bye';
  } else if ((score.leg_bye || 0) > 0) {
    extraType = 'legbye';
  }

  let batRuns = 0;
  let extraRuns = 0;
  if (extraType === 'wide') {
    extraRuns = score.runs || 1;
  } else if (extraType === 'noball') {
    batRuns = score.runs || 0;
    extraRuns = score.noball_runs || 1;
  } else if (extraType === 'bye' || extraType === 'legbye') {
    extraRuns = (score.bye || 0) + (score.leg_bye || 0) || score.runs || 1;
  } else {
    batRuns = score.runs || 0;
  }

  const totalRuns = batRuns + extraRuns;
  const isWicket = Boolean(score.is_wicket || score.out || providerBall.batsmanout_id);
  const boundaryType = score.six ? '6' : score.four ? '4' : 'none';
  const isBoundary = boundaryType !== 'none';

  let label = String(totalRuns);
  if (isWicket) label = 'W';
  else if (extraType === 'wide') label = extraRuns > 1 ? `${extraRuns}Wd` : 'Wd';
  else if (extraType === 'noball') label = batRuns > 0 ? `${batRuns}Nb` : 'Nb';
  else if (extraType === 'bye') label = `${extraRuns}B`;
  else if (extraType === 'legbye') label = `${extraRuns}Lb`;

  return {
    matchId: matchDoc.matchId,
    providerEventId: String(providerBall.id),
    seq,
    innings,
    over,
    ballInOver,
    batsman: providerBall.batsman?.fullname || 'Batsman',
    nonStriker: '',
    bowler: providerBall.bowler?.fullname || 'Bowler',
    runs: totalRuns,
    batRuns,
    extraRuns,
    extraType,
    isLegal,
    isWicket,
    wicketType: isWicket ? 'out' : 'none',
    dismissedPlayer: isWicket ? providerBall.batsman?.fullname || null : null,
    isBoundary,
    boundaryType,
    label,
    scoreSnapshot: {
      runs: matchDoc.runs,
      wickets: matchDoc.wickets,
      overs: matchDoc.overs,
      runRate: matchDoc.runRate,
      legalBalls: matchDoc.legalBalls,
    },
    commentary: '',
    commentaryStatus: 'pending',
  };
}

function triggerAsyncProviderCommentary(ballDoc) {
  generateBallCommentary(ballDoc)
    .then(async (commentary) => {
      if (commentary) {
        await Ball.updateOne(
          { _id: ballDoc._id },
          { $set: { commentary, commentaryStatus: 'ready' } }
        );
        broadcastCommentaryUpdate(ballDoc.matchId, ballDoc.seq, commentary);
      } else {
        await Ball.updateOne(
          { _id: ballDoc._id },
          { $set: { commentaryStatus: 'failed' } }
        );
      }
    })
    .catch(() => {});
}

async function syncFixtureBalls(fixture, matchDoc) {
  const rawBalls = Array.isArray(fixture.balls) ? fixture.balls : [];
  if (rawBalls.length === 0) return;

  // Sort chronologically
  const sorted = [...rawBalls].sort((a, b) => {
    const sbA = String(a.scoreboard || 'S1');
    const sbB = String(b.scoreboard || 'S1');
    if (sbA !== sbB) return sbA.localeCompare(sbB);
    if ((a.ball || 0) !== (b.ball || 0)) return (a.ball || 0) - (b.ball || 0);
    return (a.id || 0) - (b.id || 0);
  });

  const existingIds = new Set(
    (
      await Ball.find({
        matchId: matchDoc.matchId,
        providerEventId: { $ne: null },
      })
        .select('providerEventId')
        .lean()
    ).map((b) => b.providerEventId)
  );

  const newBalls = sorted.filter((b) => !existingIds.has(String(b.id)));
  if (newBalls.length === 0) return;

  let seq = matchDoc.currentSeq || 0;
  const completedOversToScore = new Set();

  // Only trigger live Gemini commentary for the latest 3 new balls to avoid API burst on initial load
  const commentaryStartIdx = Math.max(0, newBalls.length - 3);

  for (let i = 0; i < newBalls.length; i += 1) {
    const pb = newBalls[i];
    seq += 1;
    const mapped = mapProviderBall(pb, matchDoc, seq);

    try {
      const created = await Ball.create(mapped);
      const plainBall = created.toObject();
      matchDoc.currentSeq = seq;
      await Match.updateOne({ _id: matchDoc._id }, { $set: { currentSeq: seq } });

      broadcastBall(matchDoc.matchId, plainBall, matchDoc.toObject());

      if (i >= commentaryStartIdx) {
        triggerAsyncProviderCommentary(plainBall);
      }

      if (mapped.isLegal && mapped.ballInOver === 6) {
        completedOversToScore.add(`${mapped.innings}:${mapped.over}`);
      }
    } catch (err) {
      if (err.code !== 11000) {
        console.error('Error saving provider ball:', err.message);
      }
    }
  }

  for (const key of completedOversToScore) {
    const [innStr, ovStr] = key.split(':');
    const innings = parseInt(innStr, 10);
    const over = parseInt(ovStr, 10);
    const scoreResult = await scorePredictionsForOver(matchDoc.matchId, innings, over);
    if (scoreResult.scoredCount > 0) {
      const leaderboard = await getMatchLeaderboard(matchDoc.matchId);
      broadcastLeaderboardUpdate(matchDoc.matchId, leaderboard, {
        innings,
        over,
        actualRuns: scoreResult.actualRuns,
        actualBucket: scoreResult.actualBucket,
      });
    }
  }
}

async function syncLiveMatches() {
  try {
    const liveFixtures = await sportmonksService.fetchLivescores();
    const liveMatchIds = new Set();

    for (const fixture of liveFixtures) {
      const data = mapFixtureToMatchData(fixture, 'live', true);
      liveMatchIds.add(data.matchId);

      const matchDoc = await Match.findOneAndUpdate(
        { matchId: data.matchId },
        { $set: data, $setOnInsert: { currentSeq: 0 } },
        { upsert: true, new: true }
      );

      await syncFixtureBalls(fixture, matchDoc);

      // Refresh matchDoc with latest currentSeq so broadcast has accurate state
      const latestMatch = await Match.findById(matchDoc._id).lean();

      const extraScored = await scoreCompletedOversForMatch(matchDoc.matchId);
      if (extraScored > 0) {
        const leaderboard = await getMatchLeaderboard(matchDoc.matchId);
        broadcastLeaderboardUpdate(matchDoc.matchId, leaderboard, {
          innings: matchDoc.innings,
          over: Math.max(0, Math.floor((matchDoc.legalBalls || 0) / 6) - 1),
        });
      }

      const io = getIO();
      if (io && latestMatch) {
        io.to(`match:${matchDoc.matchId}`).emit('match:state', {
          type: 'match_state',
          match: latestMatch,
        });
      }
    }

    // Any previously live sportmonks match no longer in livescores -> refresh or mark completed
    const staleLiveMatches = await Match.find({
      source: 'sportmonks',
      category: 'live',
      matchId: { $nin: Array.from(liveMatchIds) },
    });

    for (const m of staleLiveMatches) {
      try {
        const updatedFixture = await sportmonksService.fetchFixtureById(m.providerMatchId, false);
        if (updatedFixture) {
          const cat = isProviderStatusLive(updatedFixture, false) ? 'live' : 'recent';
          const data = mapFixtureToMatchData(updatedFixture, cat, false);
          await Match.updateOne({ _id: m._id }, { $set: data });
        }
      } catch {
        // Keep last valid score
      }
    }
  } catch (err) {
    // Never replace valid scores with empty/fabricated data; mark live sportmonks matches as stale
    await Match.updateMany(
      { source: 'sportmonks', category: 'live' },
      { $set: { isStale: true, staleReason: err.message } }
    ).catch(() => {});
  }
}

async function syncUpcomingAndRecentMatches() {
  try {
    const [upcoming, recent] = await Promise.all([
      sportmonksService.fetchUpcomingFixtures(8),
      sportmonksService.fetchRecentFixtures(8),
    ]);

    for (const f of upcoming) {
      const data = mapFixtureToMatchData(f, 'upcoming', false);
      await Match.findOneAndUpdate(
        { matchId: data.matchId },
        { $set: data, $setOnInsert: { currentSeq: 0 } },
        { upsert: true }
      );
    }

    for (const f of recent) {
      const data = mapFixtureToMatchData(f, 'recent', false);
      await Match.findOneAndUpdate(
        { matchId: data.matchId },
        { $set: data, $setOnInsert: { currentSeq: 0 } },
        { upsert: true }
      );
    }
  } catch (err) {
    console.error('Upcoming/recent sync error:', err.message);
  }
}

async function syncSingleRealMatch(matchId) {
  const match = await Match.findOne({ matchId, source: 'sportmonks' });
  if (!match || !match.providerMatchId) return null;

  try {
    const fixture = await sportmonksService.fetchFixtureById(
      match.providerMatchId,
      match.category === 'live'
    );
    if (!fixture) return match;

    const cat = isProviderStatusLive(fixture, match.category === 'live')
      ? 'live'
      : fixture.status === 'NS'
      ? 'upcoming'
      : 'recent';
    const data = mapFixtureToMatchData(fixture, cat, cat === 'live');
    const updated = await Match.findOneAndUpdate(
      { _id: match._id },
      { $set: data },
      { new: true }
    );
    await syncFixtureBalls(fixture, updated);
    return updated;
  } catch (err) {
    match.isStale = true;
    match.staleReason = err.message;
    await match.save();
    return match;
  }
}

function startRealMatchSync(intervalMs = 15000) {
  // Initial sync on startup (non-blocking)
  syncLiveMatches().catch(() => {});
  syncUpcomingAndRecentMatches().catch(() => {});

  if (syncInterval) clearInterval(syncInterval);
  let tickCount = 0;
  syncInterval = setInterval(() => {
    tickCount += 1;
    syncLiveMatches().catch(() => {});
    if (tickCount % 8 === 0) {
      syncUpcomingAndRecentMatches().catch(() => {});
    }
  }, intervalMs);

  return syncInterval;
}

function stopRealMatchSync() {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
}

module.exports = {
  parseOversToLegalBalls,
  mapFixtureToMatchData,
  mapProviderBall,
  syncLiveMatches,
  syncUpcomingAndRecentMatches,
  syncSingleRealMatch,
  startRealMatchSync,
  stopRealMatchSync,
};
