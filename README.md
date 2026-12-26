# Krikbuzz Live

A real-time, AI-powered cricket match centre built with React, Vite, Tailwind CSS, Node.js, Express, MongoDB Atlas, Socket.IO, Sportmonks Cricket API, and Google Gemini.

## Feature Status

| ID | Feature | Status | Notes |
| :--- | :--- | :--- | :--- |
| **M1** | Auth & Roles (`fan`, `admin`) | Implemented & Tested | `bcryptjs` hashing, JWT Bearer auth, server-side role enforcement |
| **M2** | Live Feed & Scorecard | Implemented & Tested | Real Sportmonks matches, monotonic `seq` in MongoDB, legal-ball overs, run rate, strike rotation |
| **M3** | Realtime & Reconnect Replay | Implemented & Tested | `/ws?matchId=<id>&since=<seq>`, <1s fan-out to 50+ clients, race-free missed-ball replay |
| **M4** | Predictions & Leaderboard | Implemented & Tested | `0-5`, `6-10`, `11+` buckets, over-start lock, 10/3/0 scoring, Top-3 podium leaderboard |
| **M5** | Fan Chat & AI Moderation | Implemented & Tested | Realtime match chat, 5 msgs/10s rate limit (`429`), fail-closed Gemini moderation (`422`/`503`) |
| **M6** | AI Commentary & Ask the Match | Implemented & Tested | Non-blocking async commentary + conversational cricket AI search (DB + Sportmonks + Wikipedia) |
| **M7** | Product Quality & UI | Implemented & Tested | Mobile-first responsive UI, Light/Dark mode, cricket batting logo, loading/empty/error states, ARIA |
| **Bonus** | Voice "Ask the match" | Implemented | Web Speech API microphone input in Ask Krikbuzz AI |

## Tech Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router, Axios, Socket.IO Client, Lucide Icons
- **Backend**: Node.js, Express.js, MongoDB Atlas, Mongoose, Socket.IO, JWT, bcryptjs, Google Gemini API (`gemini-3.5-flash-lite`), Sportmonks Cricket API v2.0
- **Testing**: Jest, Supertest, MongoDB Memory Server, Socket.IO Client

## Folder Structure

```
KrikBuzz/
├── backend/
│   ├── config/          # MongoDB connection & DNS SRV handling
│   ├── controllers/     # Auth, match, prediction, chat handlers
│   ├── middleware/      # JWT auth, role guard, chat rate limiter
│   ├── models/          # User, Match, Ball, Prediction, ChatMessage
│   ├── routes/          # Express API routes
│   ├── services/        # Sportmonks, realMatchSync, Gemini AI, webSearch, predictionService, matchStats
│   ├── sockets/         # Socket.IO /ws server & race-free replay buffer
│   ├── tests/           # Jest integration, WebSocket & Sportmonks tests
│   ├── utils/           # Cricket math helpers
│   ├── app.js           # Express app
│   ├── server.js        # Server entrypoint
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/  # Navbar, MatchSelector, Scoreboard, ScorecardTable, BallFeed, PredictionPanel, LeaderboardPanel, FanChat, AskMatchPanel
│   │   ├── context/     # AuthContext, ThemeContext (Dark/Light mode)
│   │   ├── hooks/       # useMatchSocket
│   │   ├── pages/       # MatchCentrePage, LoginPage, SignupPage
│   │   ├── services/    # Axios API client with AbortController
│   │   ├── utils/       # Badge & time formatters
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── netlify.toml
│   └── .env.example
├── render.yaml
├── ARCHITECTURE.md
└── README.md
```

## Setup & Installation

### 1. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
# Fill in MONGODB_URI, JWT_SECRET, GEMINI_API_KEY, SPORTMONKS_API_TOKEN, CLIENT_URL
npm run dev
```

### 2. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
# Fill in VITE_API_URL and VITE_SOCKET_URL
npm run dev
```

### 3. Run Tests

```bash
cd backend
npm test
```

## Environment Variables

See [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example).

**Backend (`backend/.env`)**:
- `PORT`: Server port (default `5000`)
- `MONGODB_URI`: MongoDB Atlas connection string
- `JWT_SECRET`: Secret key for signing JWTs
- `GEMINI_API_KEY`: Google Gemini API key
- `SPORTMONKS_API_TOKEN`: Sportmonks Cricket API v2.0 token
- `CLIENT_URL`: Allowed frontend origin for CORS
- `NODE_ENV`: `development` or `production`

**Frontend (`frontend/.env`)**:
- `VITE_API_URL`: Backend REST API base URL (e.g. `http://localhost:5000/api`)
- `VITE_SOCKET_URL`: Backend WebSocket base URL (e.g. `http://localhost:5000`)

## Test Logins

- **Fan Account**: Sign up directly in the UI (`/signup`) or via `POST /api/auth/signup` with `{ "name": "Test Fan", "email": "fan@example.com", "password": "password123" }`. Signup always assigns `role: "fan"` server-side.
- **Admin Account**: For security, admin roles cannot be self-assigned via `/signup`. To test admin-only routes (`POST /api/matches/:id/sync`), promote a user document in MongoDB (`role: "admin"`) and log in via `/login` or `POST /api/auth/login`.

## Required API Endpoints

- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` → `{ "token", "user" }`
- `POST /api/auth/login` → `{ "token", "user" }`
- `GET /api/matches` → `{ "matches": [...] }`
- `GET /api/matches/:id` → `{ "match": {...} }`
- `GET /api/matches/:id/balls?since=<seq>` → `{ "balls": [...] }`
- `POST /api/matches/:id/predictions` (Auth) → `{ "innings", "over", "bucket" }`
- `GET /api/matches/:id/leaderboard` → `{ "leaderboard": [...] }`
- `POST /api/matches/:id/chat` (Auth, 5/10s limit, AI moderated) → `{ "text" }`
- `POST /api/matches/:id/ask` → `{ "question", "history" }` → `{ "answer", "sources", "lastUpdatedAt", "usedWebSearch" }`
- `POST /api/matches/:id/sync` (Admin only) → Refreshes match data from Sportmonks

## AI Usage Log

1. **Runtime AI Features (`gemini-3.5-flash-lite`)**:
   - **Ball Commentary**: Async, non-blocking 1-sentence commentary generated strictly from each delivery's JSON facts with in-flight deduplication (`commentaryInFlight`).
   - **Chat Moderation**: Fail-closed toxicity/profanity check (`422` for abusive messages, `503` if AI is unavailable so unmoderated text is never stored or broadcast).
   - **Ask Krikbuzz AI**: Synthesizes natural-language answers strictly from MongoDB match stats/lineups, Sportmonks ICC team rankings, and Wikipedia search summaries (`webSearchService.js`), returning verified source links and refusing to fabricate missing stats.
2. **Development Assistance**:
   - AI coding assistance was used to scaffold Express/Mongoose boilerplate, React Tailwind components, Jest test suites, and debug Sportmonks API field mapping (`batsman_one_on_creeze_id`, `lineup`) and React `useEffect` hook stability. All endpoints, WebSocket replay logic, and UI flows were verified against live MongoDB Atlas, Sportmonks, and Gemini APIs.

## Deployment

- **Backend (Render)**: Configured via [render.yaml](render.yaml) (`rootDir: backend`, `npm install`, `npm start`, health check `/api/health`).
- **Frontend (Netlify)**: Configured via [frontend/netlify.toml](frontend/netlify.toml) (`npm run build`, publish `dist`, SPA redirect rules).
