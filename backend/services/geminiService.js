const { GoogleGenerativeAI } = require('@google/generative-ai');
const sportmonksService = require('./sportmonksService');
const webSearchService = require('./webSearchService');

let genAIInstance = null;
const commentaryInFlight = new Set();

function getModel(generationConfig = {}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key') {
    return null;
  }
  if (!genAIInstance) {
    genAIInstance = new GoogleGenerativeAI(apiKey);
  }
  return genAIInstance.getGenerativeModel({
    model: 'gemini-3.5-flash-lite',
    generationConfig,
  });
}

/**
 * Generates a short 1-line commentary strictly from supplied ball data.
 * Deduplicates in-flight requests per delivery and never blocks live scoring.
 */
async function generateBallCommentary(ballData) {
  const dedupeKey = `${ballData.matchId}:${ballData.seq}`;
  if (commentaryInFlight.has(dedupeKey)) {
    return null;
  }

  const model = getModel({ maxOutputTokens: 55, temperature: 0.3 });
  if (!model) {
    return null;
  }

  commentaryInFlight.add(dedupeKey);
  const prompt = [
    'Write 1 crisp cricket commentary sentence (max 16 words) using ONLY these facts. Do NOT invent players or events:',
    JSON.stringify({
      over: `${ballData.over}.${ballData.ballInOver}`,
      bat: ballData.batsman,
      bowl: ballData.bowler,
      runs: ballData.runs,
      extra: ballData.extraType !== 'none' ? ballData.extraType : undefined,
      wicket: ballData.isWicket || undefined,
      boundary: ballData.boundaryType !== 'none' ? ballData.boundaryType : undefined,
      score: `${ballData.scoreSnapshot?.runs}/${ballData.scoreSnapshot?.wickets}`,
    }),
  ].join('\n');

  try {
    const result = await Promise.race([
      model.generateContent(prompt),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Gemini commentary timeout')), 5000)
      ),
    ]);
    const text = result?.response?.text()?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    commentaryInFlight.delete(dedupeKey);
  }
}

const OBVIOUS_ABUSE_REGEX =
  /\b(fuck|shit|bitch|asshole|bastard|dick|cunt|whore|slut|retard|faggot|nigger|kill yourself|kys)\b/i;

/**
 * Moderates a fan chat message using Gemini AI (fail-closed).
 */
async function moderateChatMessage(text) {
  if (OBVIOUS_ABUSE_REGEX.test(text)) {
    return { allowed: false, reason: 'Message contains abusive or offensive language.' };
  }

  const model = getModel({ maxOutputTokens: 60, temperature: 0 });
  if (!model) {
    return {
      allowed: false,
      serviceUnavailable: true,
      reason: 'AI moderation service is not configured.',
    };
  }

  const prompt = [
    'Moderate this live cricket fan chat message for abuse, hate speech, harassment, profanity, or threats.',
    'Reply ONLY with JSON: {"allowed":true} or {"allowed":false,"reason":"brief reason"}',
    `Message: ${JSON.stringify(text)}`,
  ].join('\n');

  try {
    const result = await Promise.race([
      model.generateContent(prompt),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Gemini moderation timeout')), 5000)
      ),
    ]);
    const raw = result?.response?.text()?.trim() || '';
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return {
        allowed: false,
        serviceUnavailable: true,
        reason: 'Moderation check returned an invalid response.',
      };
    }
    const parsed = JSON.parse(jsonMatch[0]);
    if (typeof parsed.allowed !== 'boolean') {
      return {
        allowed: false,
        serviceUnavailable: true,
        reason: 'Moderation check could not verify message safety.',
      };
    }
    return {
      allowed: parsed.allowed,
      reason: parsed.reason || (parsed.allowed ? '' : 'Message rejected by moderation.'),
    };
  } catch {
    return {
      allowed: false,
      serviceUnavailable: true,
      reason: 'Moderation service temporarily unavailable.',
    };
  }
}

function needsRankingsLookup(question) {
  return /\b(rank|ranking|rankings|icc|no\.?\s*1|number\s*1|standing|standings|table)\b/i.test(
    question
  );
}

function isPurelyCurrentMatchScoreQuery(question, facts) {
  const q = question.toLowerCase();
  const teamNames = (facts?.title || '').toLowerCase();
  const mentionsPureScore =
    /^(what is the (current )?score|how many (runs|wickets|boundaries|fours|sixes)|who is the top (scorer|bowler)|what is the (current )?run rate|who won the toss|what is the venue|who is batting|who is bowling|playing xi|who is (the )?captain)\??$/i.test(
      q.trim()
    );
  return mentionsPureScore && Boolean(teamNames);
}

/**
 * Answers unrestricted natural-language cricket questions using:
 * 1. Verified MongoDB match data (selected match, lineups, captains, all live/upcoming/recent matches)
 * 2. Sportmonks ICC Team Rankings (when relevant)
 * 3. External Web Search (Wikipedia) for records, rules, players, tournaments, past matches
 * 4. Conversation history for follow-up context
 */
async function answerMatchQuestion(question, verifiedFacts, history = []) {
  const cleanQuestion = String(question || '').trim();
  const sources = [];
  let usedWebSearch = false;
  let lastUpdatedAt = verifiedFacts?.lastUpdatedAt || new Date().toISOString();

  let rankingsContext = null;
  let webResults = null;

  const shouldFetchRankings = needsRankingsLookup(cleanQuestion);
  const shouldFetchWeb = !isPurelyCurrentMatchScoreQuery(cleanQuestion, verifiedFacts);

  await Promise.all([
    shouldFetchRankings
      ? sportmonksService
          .fetchTeamRankings()
          .then((data) => {
            if (Array.isArray(data) && data.length > 0) {
              rankingsContext = data.slice(0, 6).map((r) => ({
                format: r.type,
                gender: r.gender,
                topTeams: (r.team || []).slice(0, 5).map((t) => ({
                  pos: t.ranking?.position,
                  name: t.name,
                  points: t.ranking?.points,
                  rating: t.ranking?.rating,
                })),
              }));
              sources.push({
                title: 'Sportmonks Official ICC Team Rankings',
                url: 'https://www.icc-cricket.com/rankings',
              });
            }
          })
          .catch(() => {})
      : Promise.resolve(),
    shouldFetchWeb
      ? webSearchService
          .searchCricketWeb(cleanQuestion)
          .then((res) => {
            if (res && res.snippets?.length > 0) {
              webResults = res;
              usedWebSearch = true;
              lastUpdatedAt = res.fetchedAt || lastUpdatedAt;
              for (const s of res.sources || []) {
                sources.push(s);
              }
            }
          })
          .catch(() => {})
      : Promise.resolve(),
  ]);

  if (verifiedFacts?.source === 'sportmonks' && verifiedFacts?.title) {
    sources.unshift({
      title: `Sportmonks Live Data: ${verifiedFacts.title}`,
      url: null,
    });
  }

  const conciseMatchContext = verifiedFacts
    ? {
        selectedMatch: {
          title: verifiedFacts.title,
          league: verifiedFacts.leagueName,
          status: verifiedFacts.matchStatusText || verifiedFacts.status,
          innings: verifiedFacts.innings,
          battingTeam: verifiedFacts.battingTeam,
          bowlingTeam: verifiedFacts.bowlingTeam,
          score: `${verifiedFacts.runs}/${verifiedFacts.wickets} (${verifiedFacts.overs} ov)`,
          runRate: verifiedFacts.runRate,
          target: verifiedFacts.target,
          note: verifiedFacts.note,
          venue: verifiedFacts.venue?.name
            ? `${verifiedFacts.venue.name}${verifiedFacts.venue.city ? `, ${verifiedFacts.venue.city}` : ''}`
            : undefined,
          toss: verifiedFacts.toss?.winnerName
            ? `${verifiedFacts.toss.winnerName} (${verifiedFacts.toss.elected})`
            : undefined,
          striker: verifiedFacts.striker,
          nonStriker: verifiedFacts.nonStriker,
          currentBowler: verifiedFacts.currentBowler,
          topScorer: verifiedFacts.topScorer,
          topBowler: verifiedFacts.topBowler,
          boundaries: verifiedFacts.boundaries,
          batters: (verifiedFacts.batters || []).slice(0, 8),
          bowlers: (verifiedFacts.bowlers || []).slice(0, 6),
          inningsList: verifiedFacts.inningsList,
          lineup: (verifiedFacts.lineup || []).map((p) => ({
            name: p.name,
            team: p.teamShortName,
            role: p.position,
            captain: p.captain || undefined,
            wk: p.wicketkeeper || undefined,
          })),
        },
        otherMatchesInDB: verifiedFacts.allMatchesSummary,
      }
    : null;

  const model = getModel({ maxOutputTokens: 280, temperature: 0.25 });
  if (!model) {
    return {
      answer: buildFallbackGroundedAnswer(cleanQuestion, verifiedFacts, webResults),
      sources,
      lastUpdatedAt,
      usedWebSearch,
    };
  }

  const recentHistory = Array.isArray(history)
    ? history
        .slice(-6)
        .filter((h) => h && typeof h.text === 'string' && (h.role === 'user' || h.role === 'assistant'))
        .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.text}`)
        .join('\n')
    : '';

  const promptParts = [
    'You are Krikbuzz AI, a helpful, conversational cricket search assistant.',
    'STRICT GROUNDING RULES:',
    '1. Answer natural-language cricket questions using the VERIFIED MATCH DATABASE, OFFICIAL RANKINGS, and WEB SEARCH CONTEXT provided below.',
    '2. NEVER invent scores, wickets, player statistics, captains, or match results that are not in the provided context.',
    '3. If a fact is not available in the provided context, clearly say you cannot verify it rather than guessing.',
    '4. If the question is completely unrelated to cricket, politely explain you specialize in cricket.',
    '5. Keep answers clear, well-structured, and concise (2-4 sentences or short bullet points).',
    '',
    conciseMatchContext ? `VERIFIED MATCH DATABASE:\n${JSON.stringify(conciseMatchContext)}` : '',
    rankingsContext ? `\nOFFICIAL ICC TEAM RANKINGS:\n${JSON.stringify(rankingsContext)}` : '',
    webResults?.snippets?.length
      ? `\nWEB SEARCH CONTEXT:\n${webResults.snippets.join('\n')}`
      : '',
    recentHistory ? `\nCONVERSATION HISTORY:\n${recentHistory}` : '',
    `\nUSER QUESTION: ${cleanQuestion}`,
  ].filter(Boolean);

  try {
    const result = await Promise.race([
      model.generateContent(promptParts.join('\n')),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Gemini ask timeout')), 7000)
      ),
    ]);
    const text = result?.response?.text()?.trim();
    return {
      answer: text || buildFallbackGroundedAnswer(cleanQuestion, verifiedFacts, webResults),
      sources,
      lastUpdatedAt,
      usedWebSearch,
    };
  } catch {
    return {
      answer: buildFallbackGroundedAnswer(cleanQuestion, verifiedFacts, webResults),
      sources,
      lastUpdatedAt,
      usedWebSearch,
    };
  }
}

function buildFallbackGroundedAnswer(question, facts, webResults) {
  if (webResults?.snippets?.length > 0) {
    return webResults.snippets[0];
  }
  const q = (question || '').toLowerCase();
  if (!facts || (facts.totalBallsRecorded === 0 && facts.runs === 0 && facts.status === 'upcoming')) {
    return 'This match has not started yet, so live statistics are currently unavailable.';
  }
  if (q.includes('top scorer') || q.includes('most runs') || q.includes('highest')) {
    if (!facts.topScorer) {
      return 'No batting runs have been recorded yet.';
    }
    return `The current top scorer is ${facts.topScorer.name} with ${facts.topScorer.runs} runs off ${facts.topScorer.balls} balls.`;
  }
  if (q.includes('wicket')) {
    return `${facts.wickets} wicket(s) have fallen so far in innings ${facts.innings} (${facts.runs}/${facts.wickets} in ${facts.overs} overs).`;
  }
  if (q.includes('run rate')) {
    return `The current run rate is ${facts.runRate} runs per over (${facts.runs}/${facts.wickets} in ${facts.overs} overs).`;
  }
  if (q.includes('boundar') || q.includes('four') || q.includes('six')) {
    return `So far, ${facts.boundaries.total} boundaries have been hit (${facts.boundaries.fours} fours and ${facts.boundaries.sixes} sixes).`;
  }
  if (q.includes('run') || q.includes('score')) {
    return `${facts.battingTeam} are ${facts.runs}/${facts.wickets} after ${facts.overs} overs (run rate: ${facts.runRate}).`;
  }
  return `Based on verified match data: ${facts.battingTeam} are ${facts.runs}/${facts.wickets} in ${facts.overs} overs (RR: ${facts.runRate}).`;
}

module.exports = {
  generateBallCommentary,
  moderateChatMessage,
  answerMatchQuestion,
};
