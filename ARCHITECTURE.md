# Krikbuzz Live — Architecture

## 1. System Architecture Diagram

```mermaid
flowchart TD
    Client["React + Vite Client (Dark/Light UI)"]
    API["Express REST API (/api/*)"]
    WS["Socket.IO Server (/ws)"]
    Sync["Sportmonks Sync Service (15s poll + cache)"]
    SM["Sportmonks Cricket API v2.0"]
    Gemini["Google Gemini 3.5 Flash Lite"]
    Wiki["Wikipedia Search & Summary API"]
    DB["MongoDB Atlas (Mongoose)"]

    Client -- "REST (Axios + JWT)" --> API
    Client -- "WebSocket (/ws?matchId&since)" --> WS
    API --> DB
    WS --> DB
    Sync -- "Fetch livescores, fixtures, lineup, rankings" --> SM
    Sync -- "Upsert Match & deduplicated Balls" --> DB
    Sync -- "Broadcast ball, match:state, leaderboard:update" --> WS
    Sync -- "Async non-blocking commentary" --> Gemini
    API -- "Chat moderation (fail-closed)" --> Gemini
    API -- "Ask Krikbuzz AI (DB + Rankings + Web)" --> Gemini
    API -- "External cricket facts & URLs" --> Wiki
```

## 2. Data Model (MongoDB / Mongoose)

| Collection | Key Fields | Indexes & Constraints |
| :--- | :--- | :--- |
| **User** | `name`, `email`, `passwordHash` (`select: false`), `role` (`fan` \| `admin`) | Unique index on `email` |
| **Match** | `matchId`, `source` (`sportmonks`), `category` (`live` \| `upcoming` \| `recent`), `teamA`, `teamB`, `runs`, `wickets`, `legalBalls`, `overs`, `runRate`, `currentSeq`, `striker`, `nonStriker`, `currentBowler`, `battingStats`, `bowlingStats`, `lineup`, `venue`, `toss`, `isStale` | Unique index on `matchId`; compound `{ source: 1, category: 1 }` |
| **Ball** | `matchId`, `providerEventId`, `seq`, `innings`, `over`, `ballInOver`, `batsman`, `bowler`, `runs`, `batRuns`, `extraRuns`, `extraType`, `isLegal`, `isWicket`, `boundaryType`, `label`, `scoreSnapshot`, `commentary`, `commentaryStatus` | Unique `{ matchId: 1, seq: 1 }`; unique partial `{ matchId: 1, providerEventId: 1 }`; `{ matchId: 1, innings: 1, over: 1 }` |
| **Prediction** | `matchId`, `userId`, `userName`, `innings`, `over`, `bucket` (`0-5` \| `6-10` \| `11+`), `actualRuns`, `actualBucket`, `points`, `scored` | Unique `{ matchId: 1, userId: 1, innings: 1, over: 1 }`; `{ matchId: 1, innings: 1, over: 1, scored: 1 }` |
| **ChatMessage** | `matchId`, `userId`, `userName`, `userRole`, `text` | `{ matchId: 1, createdAt: -1 }`; `{ userId: 1, createdAt: -1 }` |

## 3. WebSocket Broadcasting & Reconnection Replay

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Socket.IO (/ws)
    participant DB as MongoDB

    C->>S: Connect (?matchId=70808&since=12)
    S->>S: Add socket to replayingSockets[70808]
    S->>DB: Find Balls where matchId=70808 & seq > 12 (asc)
    Note over S: Live balls arriving now are buffered in socket.data.pendingLiveEvents
    DB-->>S: Balls 13, 14
    S-->>C: Emit ball seq 13, 14
    S-->>C: Flush & deduplicate pendingLiveEvents (seq > 14)
    S->>S: Remove from replayingSockets & socket.join("match:70808")
    S-->>C: Emit replay:complete
```

## 4. Prediction Locking & Scoring

- **Locking**: `POST /api/matches/:id/predictions` rejects requests if `innings < match.innings`, `over < currentOverIndex`, or any `Ball` document already exists for `(matchId, innings, over)`.
- **Scoring**: When an over finishes (`ballInOver === 6` or `over < currentOverIndex`), `scorePredictionsForOver` sums `Ball.runs` for `(matchId, innings, over)`, maps to `0-5`, `6-10`, or `11+`, and atomically updates `{ _id, scored: false }` predictions with `10` (exact), `3` (adjacent), or `0` points.

## 5. Key Architectural Trade-Offs

1. **In-Memory Caching & Rate Limiting vs. Redis**:
   - *Choice*: Used in-memory TTL caches (`sportmonksService`, `webSearchService`) and a per-user sliding-window Map (`rateLimit.js`) for single-instance deployment simplicity on Render.
   - *Trade-off*: Horizontal scaling across multiple Node pods requires swapping in `@socket.io/redis-adapter` and a Redis-backed rate limiter so state is shared across instances.
2. **Sportmonks Polling (15s) + TTL Cache vs. Provider Webhooks**:
   - *Choice*: Backend polls Sportmonks `/livescores` every 15s (cached at 10s) and `/fixtures` every 120s, deduplicating balls via `providerEventId` and marking `isStale: true` on outages without overwriting last valid scores.
   - *Trade-off*: Up to ~15s upstream latency compared to push webhooks, but avoids rate-limit exhaustion and works behind any firewall/NAT.
3. **Wikipedia Web Search + DB Grounding vs. Gemini Built-in Google Search Tool**:
   - *Choice*: Combined MongoDB match/lineup facts + Sportmonks ICC rankings + Wikipedia Search/Summary APIs, then passed concise verified context to `gemini-3.5-flash-lite`.
   - *Trade-off*: Gemini's built-in `googleSearch` tool requires paid grounding quota (`429` on free tier), whereas Wikipedia + Sportmonks works reliably on free tier with explicit verifiable URLs, at the cost of less real-time coverage for breaking off-pitch news.
4. **Fail-Closed AI Chat Moderation**:
   - *Choice*: If Gemini moderation times out or errors, `POST /api/matches/:id/chat` returns HTTP `503` and refuses to save or broadcast the message.
   - *Trade-off*: Chat availability depends on Gemini API uptime, prioritizing safety over unmoderated fallback.
