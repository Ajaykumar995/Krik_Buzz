import { Trophy, Crown, Target } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const PODIUM_STYLES = {
  1: {
    border: 'border-amber-400/50',
    bg: 'bg-gradient-to-b from-amber-500/20 via-pitch-900 to-pitch-950',
    badge: 'bg-amber-400 text-pitch-950',
    avatar: 'bg-amber-400/20 text-amber-300 border-amber-400/50',
    points: 'text-amber-300',
    order: 'order-2 sm:order-2 sm:-mt-2',
  },
  2: {
    border: 'border-slate-300/40',
    bg: 'bg-gradient-to-b from-slate-300/15 via-pitch-900 to-pitch-950',
    badge: 'bg-slate-300 text-pitch-950',
    avatar: 'bg-slate-300/20 text-slate-200 border-slate-300/40',
    points: 'text-slate-200',
    order: 'order-1 sm:order-1',
  },
  3: {
    border: 'border-orange-400/40',
    bg: 'bg-gradient-to-b from-orange-500/15 via-pitch-900 to-pitch-950',
    badge: 'bg-orange-400 text-pitch-950',
    avatar: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
    points: 'text-orange-300',
    order: 'order-3 sm:order-3',
  },
};

export default function LeaderboardPanel({ leaderboard, loading }) {
  const { user } = useAuth();
  const currentUserId = user?.id || user?._id;
  const entries = leaderboard || [];
  const topThree = entries.slice(0, 3);
  const rest = entries.slice(3);

  return (
    <section
      aria-label="Live leaderboard"
      className="rounded-2xl border border-pitch-700/80 bg-pitch-900 p-5 shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-pitch-700/60 pb-3.5">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Prediction Leaderboard
          </h2>
        </div>
        <span className="rounded-full bg-pitch-850 border border-pitch-700 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-turf-400">
          {entries.length} Ranked
        </span>
      </div>

      {loading && entries.length === 0 ? (
        <div className="py-8 space-y-2 animate-pulse">
          <div className="h-20 rounded-xl bg-pitch-850" />
          <div className="h-10 rounded-xl bg-pitch-850" />
        </div>
      ) : entries.length === 0 ? (
        <div className="py-8 text-center">
          <Target className="mx-auto h-7 w-7 text-slate-600 mb-2" aria-hidden="true" />
          <p className="text-xs font-medium text-slate-300">No scored predictions yet</p>
          <p className="mt-1 text-[11px] text-slate-500">
            Predict an upcoming over to earn points and claim #1.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Top-3 Podium */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {topThree.map((entry, idx) => {
              const rank = entry.rank || idx + 1;
              const style = PODIUM_STYLES[rank] || PODIUM_STYLES[3];
              const isMe = currentUserId && entry.userId === currentUserId;
              return (
                <div
                  key={entry.userId}
                  className={`relative rounded-xl border p-3 text-center transition-all ${
                    style.border
                  } ${style.bg} ${style.order} ${
                    isMe ? 'ring-2 ring-turf-400/80' : ''
                  }`}
                >
                  <div className="flex items-center justify-center mb-1.5">
                    <span
                      className={`inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-extrabold ${style.badge}`}
                    >
                      {rank === 1 ? (
                        <Crown className="h-3 w-3 mr-0.5" aria-hidden="true" />
                      ) : null}
                      #{rank}
                    </span>
                  </div>

                  <div
                    className={`mx-auto flex h-9 w-9 items-center justify-center rounded-full border font-bold text-xs ${style.avatar}`}
                  >
                    {getInitials(entry.userName)}
                  </div>

                  <p className="mt-2 truncate text-xs font-bold text-white">
                    {entry.userName}
                    {isMe && (
                      <span className="ml-1 text-[9px] font-bold uppercase text-turf-400">
                        (You)
                      </span>
                    )}
                  </p>

                  <p className={`mt-1 font-mono text-lg font-extrabold ${style.points}`}>
                    {entry.totalPoints}
                    <span className="ml-0.5 text-[10px] font-normal text-slate-400">
                      pts
                    </span>
                  </p>

                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {entry.correctPredictions ?? entry.exactHits ?? 0} exact •{' '}
                    {entry.accuracy ?? 0}% acc
                  </p>
                </div>
              );
            })}
          </div>

          {/* Remaining Ranked List */}
          {rest.length > 0 && (
            <ol className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
              {rest.map((entry, idx) => {
                const rank = entry.rank || idx + 4;
                const isMe = currentUserId && entry.userId === currentUserId;
                return (
                  <li
                    key={entry.userId}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                      isMe
                        ? 'border-turf-500/60 bg-turf-500/10'
                        : 'border-pitch-800 bg-pitch-950/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 text-center font-mono text-[11px] font-bold text-slate-400">
                        #{rank}
                      </span>
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-pitch-700 bg-pitch-850 text-[10px] font-bold text-slate-200">
                        {getInitials(entry.userName)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {entry.userName}
                          {isMe && (
                            <span className="ml-1.5 rounded bg-turf-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-turf-400">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {entry.correctPredictions ?? entry.exactHits ?? 0}/
                          {entry.predictionsCount} exact ({entry.accuracy ?? 0}%)
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-extrabold text-turf-400">
                      {entry.totalPoints}{' '}
                      <span className="text-[10px] font-normal text-slate-400">pts</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
