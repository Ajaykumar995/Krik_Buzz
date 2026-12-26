const BASE_URL = 'https://cricket.sportmonks.com/api/v2.0';

const cache = new Map();

function getToken() {
  const token = process.env.SPORTMONKS_API_TOKEN;
  if (!token || token === 'your_sportmonks_cricket_api_token') {
    throw new Error('SPORTMONKS_API_TOKEN is not configured');
  }
  return token;
}

async function fetchWithCache(cacheKey, urlPath, ttlMs = 10000) {
  const now = Date.now();
  const cached = cache.get(cacheKey);
  if (cached && now - cached.timestamp < ttlMs) {
    return cached.data;
  }

  const token = getToken();
  const separator = urlPath.includes('?') ? '&' : '?';
  const url = `${BASE_URL}${urlPath}${separator}api_token=${encodeURIComponent(token)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (res.status === 429) {
      throw new Error('Sportmonks API rate limit reached');
    }
    if (!res.ok) {
      throw new Error(`Sportmonks API error: HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.status === 'error' || json.message?.message) {
      throw new Error(json.message?.message || 'Sportmonks API returned an error');
    }
    const data = json.data;
    cache.set(cacheKey, { data, timestamp: now });
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchLivescores() {
  const include =
    'localteam,visitorteam,league,venue,runs,batting.batsman,bowling.bowler,balls,tosswon,lineup';
  return (await fetchWithCache('livescores', `/livescores?include=${include}`, 10000)) || [];
}

async function fetchUpcomingFixtures(limit = 8) {
  const now = new Date();
  const future = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const startStr = now.toISOString().slice(0, 10);
  const endStr = future.toISOString().slice(0, 10);
  const include = 'localteam,visitorteam,league,venue,runs';
  const data = await fetchWithCache(
    'upcoming_fixtures',
    `/fixtures?include=${include}&filter[status]=NS&filter[starts_between]=${startStr},${endStr}&sort=starting_at&per_page=${limit}`,
    120000
  );
  return Array.isArray(data) ? data.slice(0, limit) : [];
}

async function fetchRecentFixtures(limit = 8) {
  const now = new Date();
  const past = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const startStr = past.toISOString().slice(0, 10);
  const endStr = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const include = 'localteam,visitorteam,league,venue,runs,tosswon';
  const data = await fetchWithCache(
    'recent_fixtures',
    `/fixtures?include=${include}&filter[status]=Finished&filter[starts_between]=${startStr},${endStr}&sort=-starting_at&per_page=${limit}`,
    120000
  );
  return Array.isArray(data) ? data.slice(0, limit) : [];
}

async function fetchFixtureById(fixtureId, isLive = false) {
  const include =
    'localteam,visitorteam,league,venue,runs,batting.batsman,bowling.bowler,balls,tosswon,lineup';
  return fetchWithCache(
    `fixture_${fixtureId}`,
    `/fixtures/${fixtureId}?include=${include}`,
    isLive ? 10000 : 60000
  );
}

async function fetchTeamRankings() {
  const data = await fetchWithCache('team_rankings', '/team-rankings', 600000);
  return Array.isArray(data) ? data : [];
}

function clearSportmonksCache() {
  cache.clear();
}

module.exports = {
  fetchLivescores,
  fetchUpcomingFixtures,
  fetchRecentFixtures,
  fetchFixtureById,
  fetchTeamRankings,
  clearSportmonksCache,
};
