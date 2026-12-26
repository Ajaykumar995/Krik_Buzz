// In-memory sliding window rate limiter per authenticated user (5 messages / 10s)
const userTimestamps = new Map();

function createChatRateLimiter({ windowMs = 10000, maxRequests = 5 } = {}) {
  return (req, res, next) => {
    const key = req.user?._id?.toString() || req.ip;
    const now = Date.now();
    const windowStart = now - windowMs;

    const existing = userTimestamps.get(key) || [];
    const recent = existing.filter((ts) => ts > windowStart);

    if (recent.length >= maxRequests) {
      const oldestInWindow = recent[0];
      const retryAfterSec = Math.ceil((oldestInWindow + windowMs - now) / 1000);
      res.set('Retry-After', String(Math.max(1, retryAfterSec)));
      return res.status(429).json({
        error: `Rate limit exceeded. Maximum ${maxRequests} messages per ${windowMs / 1000} seconds.`,
      });
    }

    recent.push(now);
    userTimestamps.set(key, recent);
    next();
  };
}

function resetChatRateLimiter() {
  userTimestamps.clear();
}

module.exports = { createChatRateLimiter, resetChatRateLimiter };
