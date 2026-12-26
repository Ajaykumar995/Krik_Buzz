const searchCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * Searches Wikipedia for cricket-related articles and fetches concise summaries
 * for the top matches. Returns { snippets, sources, fetchedAt }.
 */
async function searchCricketWeb(query) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return { snippets: [], sources: [], fetchedAt: new Date().toISOString() };

  const cacheKey = cleanQuery.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }

  const searchQuery = /cricket|ipl|bbl|icc|odi|t20|test|wicket|batsman|bowler/i.test(cleanQuery)
    ? cleanQuery
    : `${cleanQuery} cricket`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      searchQuery
    )}&srlimit=3&format=json`;

    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'KrikbuzzLive/1.0 (cricket-ai-search)' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { snippets: [], sources: [], fetchedAt: new Date().toISOString() };
    }

    const json = await res.json();
    const hits = json?.query?.search || [];
    if (hits.length === 0) {
      return { snippets: [], sources: [], fetchedAt: new Date().toISOString() };
    }

    // Fetch rich summary for top 2 hits in parallel
    const topHits = hits.slice(0, 2);
    const summaries = await Promise.all(
      topHits.map(async (hit) => {
        const slug = encodeURIComponent(hit.title.replace(/ /g, '_'));
        const pageUrl = `https://en.wikipedia.org/wiki/${slug}`;
        try {
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`,
            {
              headers: { 'User-Agent': 'KrikbuzzLive/1.0 (cricket-ai-search)' },
              signal: controller.signal,
            }
          );
          if (sumRes.ok) {
            const sumJson = await sumRes.json();
            return {
              title: sumJson.title || hit.title,
              url: sumJson.content_urls?.desktop?.page || pageUrl,
              snippet: (sumJson.extract || stripHtml(hit.snippet)).slice(0, 500),
            };
          }
        } catch {
          // Fall back to search snippet
        }
        return {
          title: hit.title,
          url: pageUrl,
          snippet: stripHtml(hit.snippet),
        };
      })
    );

    const data = {
      snippets: summaries.map((s) => `[${s.title}]: ${s.snippet}`),
      sources: summaries.map((s) => ({ title: s.title, url: s.url })),
      fetchedAt: new Date().toISOString(),
    };

    searchCache.set(cacheKey, { data, timestamp: Date.now() });
    return data;
  } catch {
    return { snippets: [], sources: [], fetchedAt: new Date().toISOString() };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { searchCricketWeb };
