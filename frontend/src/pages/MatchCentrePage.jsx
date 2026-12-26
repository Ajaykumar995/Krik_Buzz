import { useState, useEffect, useCallback, useRef } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';
import axios from 'axios';
import { matchAPI } from '../services/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import Navbar from '../components/Navbar';
import MatchSelector from '../components/MatchSelector';
import Scoreboard from '../components/Scoreboard';
import ScorecardTable from '../components/ScorecardTable';
import BallFeed from '../components/BallFeed';
import PredictionPanel from '../components/PredictionPanel';
import LeaderboardPanel from '../components/LeaderboardPanel';
import FanChat from '../components/FanChat';
import AskMatchPanel from '../components/AskMatchPanel';

export default function MatchCentrePage() {
  const [matches, setMatches] = useState([]);
  const [selectedMatchId, setSelectedMatchId] = useState(null);
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const backoffRef = useRef(30000);

  const handleBall = useCallback(
    (event) => {
      if (!event?.ball || event.matchId !== selectedMatchId) return;
      setBalls((prev) => {
        if (prev.some((b) => b.seq === event.ball.seq)) {
          return prev;
        }
        return [...prev, event.ball].sort((a, b) => a.seq - b.seq);
      });
      if (event.match) {
        setMatch((prev) => ({ ...(prev || {}), ...event.match }));
      }
    },
    [selectedMatchId]
  );

  const handleCommentary = useCallback(
    (event) => {
      if (!event?.seq || !event?.commentary || event.matchId !== selectedMatchId) return;
      setBalls((prev) =>
        prev.map((b) =>
          b.seq === event.seq
            ? { ...b, commentary: event.commentary, commentaryStatus: 'ready' }
            : b
        )
      );
    },
    [selectedMatchId]
  );

  const handleChatMessage = useCallback(
    (msg) => {
      if (!msg?._id || msg.matchId !== selectedMatchId) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, msg];
      });
    },
    [selectedMatchId]
  );

  const handleLeaderboardUpdate = useCallback(
    (event) => {
      if (event?.matchId !== selectedMatchId) return;
      if (Array.isArray(event?.leaderboard)) {
        setLeaderboard(event.leaderboard);
      }
    },
    [selectedMatchId]
  );

  const handleMatchState = useCallback(
    (newMatch) => {
      if (!newMatch) return;
      setMatches((prev) =>
        prev.map((m) => (m.matchId === newMatch.matchId ? { ...m, ...newMatch } : m))
      );
      if (newMatch.matchId === selectedMatchId) {
        setMatch((prev) => ({ ...(prev || {}), ...newMatch }));
      }
    },
    [selectedMatchId]
  );

  const { connected, reconnecting, setLastSeq } = useMatchSocket(selectedMatchId, {
    onBall: handleBall,
    onCommentary: handleCommentary,
    onChatMessage: handleChatMessage,
    onLeaderboardUpdate: handleLeaderboardUpdate,
    onMatchState: handleMatchState,
  });

  // Single managed polling loop for the match list with exponential backoff & AbortController
  useEffect(() => {
    let active = true;
    let timerId = null;
    let currentController = null;

    const pollMatches = async () => {
      if (currentController) currentController.abort();
      currentController = new AbortController();

      try {
        const res = await matchAPI.getMatches(currentController.signal);
        if (!active) return;
        const list = res.matches || [];
        setMatches(list);
        setError('');
        backoffRef.current = 30000;

        setSelectedMatchId((prev) => {
          if (prev && list.some((m) => m.matchId === prev)) return prev;
          const firstLive = list.find((m) => m.category === 'live');
          if (firstLive) return firstLive.matchId;
          const firstRecent = list.find((m) => m.category === 'recent');
          if (firstRecent) return firstRecent.matchId;
          return list[0]?.matchId || null;
        });

        if (list.length === 0) {
          setLoading(false);
        }
      } catch (err) {
        if (!active || axios.isCancel(err)) return;
        backoffRef.current = Math.min(120000, backoffRef.current * 2);
        setError('Unable to reach Krikbuzz Live server. Retrying...');
        setLoading(false);
      }

      if (active) {
        timerId = setTimeout(pollMatches, backoffRef.current);
      }
    };

    pollMatches();

    return () => {
      active = false;
      if (timerId) clearTimeout(timerId);
      if (currentController) currentController.abort();
    };
  }, []);

  // Fetch match details, balls, leaderboard, and chat ONCE per selectedMatchId with AbortController
  useEffect(() => {
    if (!selectedMatchId) return undefined;

    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError('');

    Promise.all([
      matchAPI.getMatch(selectedMatchId, controller.signal),
      matchAPI.getBalls(selectedMatchId, undefined, controller.signal),
      matchAPI.getLeaderboard(selectedMatchId, controller.signal),
      matchAPI.getChat(selectedMatchId, controller.signal),
    ])
      .then(([matchRes, ballsRes, lbRes, chatRes]) => {
        if (!active) return;
        if (matchRes?.match) {
          setMatch(matchRes.match);
          setLastSeq(matchRes.match.currentSeq || 0);
        }
        const loadedBalls = ballsRes.balls || [];
        setBalls(loadedBalls);
        if (loadedBalls.length > 0) {
          setLastSeq(loadedBalls[loadedBalls.length - 1].seq);
        }
        setLeaderboard(lbRes.leaderboard || []);
        setChatMessages(chatRes.messages || []);
      })
      .catch((err) => {
        if (!active || axios.isCancel(err)) return;
        setError('Unable to load match details. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedMatchId, setLastSeq]);

  const handleManualRetry = () => {
    if (!selectedMatchId) return;
    setLoading(true);
    setError('');
    Promise.all([
      matchAPI.getMatches(),
      matchAPI.getMatch(selectedMatchId),
      matchAPI.getBalls(selectedMatchId),
      matchAPI.getLeaderboard(selectedMatchId),
      matchAPI.getChat(selectedMatchId),
    ])
      .then(([listRes, matchRes, ballsRes, lbRes, chatRes]) => {
        setMatches(listRes.matches || []);
        if (matchRes?.match) setMatch(matchRes.match);
        setBalls(ballsRes.balls || []);
        setLeaderboard(lbRes.leaderboard || []);
        setChatMessages(chatRes.messages || []);
      })
      .catch(() => {
        setError('Unable to load match details. Please try again.');
      })
      .finally(() => setLoading(false));
  };

  return (
    <div className="min-h-screen bg-pitch-950 text-slate-100 flex flex-col">
      <Navbar connected={connected} reconnecting={reconnecting} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 lg:py-6">
        {error && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={handleManualRetry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        <MatchSelector
          matches={matches}
          selectedMatchId={selectedMatchId}
          onSelect={(id) => {
            if (id === selectedMatchId) return;
            setBalls([]);
            setMatch(null);
            setSelectedMatchId(id);
          }}
        />

        <Scoreboard match={match} balls={balls} loading={loading} />

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <ScorecardTable match={match} />
            <BallFeed balls={balls} loading={loading} />
            {selectedMatchId && <AskMatchPanel matchId={selectedMatchId} />}
          </div>

          <div className="space-y-6 lg:col-span-5">
            {selectedMatchId && (
              <>
                <PredictionPanel
                  matchId={selectedMatchId}
                  match={match}
                  onPredictionSubmitted={() => {
                    matchAPI
                      .getLeaderboard(selectedMatchId)
                      .then((d) => setLeaderboard(d.leaderboard || []))
                      .catch(() => {});
                  }}
                />
                <LeaderboardPanel leaderboard={leaderboard} loading={loading} />
                <FanChat
                  matchId={selectedMatchId}
                  messages={chatMessages}
                  onMessageSent={handleChatMessage}
                />
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
