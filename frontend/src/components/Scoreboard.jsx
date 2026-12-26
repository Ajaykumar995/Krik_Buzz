import { Activity, MapPin, Clock, AlertTriangle } from 'lucide-react';
import { getBallBadgeClasses, formatTime } from '../utils/formatters';

export default function Scoreboard({ match, balls, loading }) {
  if (loading && !match) {
    return (
      <section
        aria-label="Live Scoreboard"
        className="rounded-2xl border border-pitch-700/70 bg-pitch-900 p-6 animate-pulse"
      >
        <div className="h-6 w-48 rounded bg-pitch-800 mb-4" />
        <div className="h-12 w-64 rounded bg-pitch-800 mb-4" />
        <div className="h-8 w-full rounded bg-pitch-800" />
      </section>
    );
  }

  if (!match) {
    return (
      <section
        aria-label="Live Scoreboard"
        className="rounded-2xl border border-pitch-700/70 bg-pitch-900 p-8 text-center"
      >
        <p className="text-sm font-semibold text-slate-200">
          No match selected or available right now.
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Select a live, upcoming, or recent match from the panels above.
        </p>
      </section>
    );
  }

  const isLiveReal = match.isLive && match.category === 'live';
  const currentOverNumber = Math.floor((match.legalBalls || 0) / 6) + 1;
  const recentBalls = (balls || []).slice(-12);

  const currentSb = `S${match.innings || 1}`;
  const findBatterStat = (name) =>
    name
      ? (match.battingStats || []).find(
          (b) => b.name === name && b.scoreboard === currentSb
        ) || (match.battingStats || []).find((b) => b.name === name)
      : null;
  const findBowlerStat = (name) =>
    name
      ? (match.bowlingStats || []).find(
          (bw) => bw.name === name && bw.scoreboard === currentSb
        ) || (match.bowlingStats || []).find((bw) => bw.name === name)
      : null;

  const strikerStat = findBatterStat(match.striker);
  const nonStrikerStat = findBatterStat(match.nonStriker);
  const bowlerStat = findBowlerStat(match.currentBowler);

  return (
    <section
      aria-label="Live Scoreboard"
      className="relative overflow-hidden rounded-2xl border border-pitch-700/80 bg-gradient-to-br from-pitch-900 via-pitch-900 to-pitch-850 p-5 sm:p-6 shadow-xl"
    >
      {match.isStale && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-300"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Live provider temporarily unavailable — showing last verified score
            {match.staleReason ? ` (${match.staleReason})` : ''}.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-pitch-700/60 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {isLiveReal ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-400">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                LIVE
              </span>
            ) : match.category === 'upcoming' ? (
              <span className="inline-flex items-center rounded-full bg-sky-500/15 border border-sky-500/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                UPCOMING
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-700/60 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {match.matchStatusText || match.status}
              </span>
            )}

            <span className="text-xs font-medium text-slate-400">
              {match.leagueName || `Innings ${match.innings}`}
              {match.matchStatusText && isLiveReal ? ` • ${match.matchStatusText}` : ''}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            {match.teamA?.logo && (
              <img
                src={match.teamA.logo}
                alt={match.teamA.name}
                className="h-7 w-7 rounded-full object-contain bg-pitch-950 p-0.5"
              />
            )}
            <h1 className="text-lg font-bold text-white sm:text-xl">
              {match.teamA?.name} ({match.teamA?.shortName}) vs {match.teamB?.name} (
              {match.teamB?.shortName})
            </h1>
            {match.teamB?.logo && (
              <img
                src={match.teamB.logo}
                alt={match.teamB.name}
                className="h-7 w-7 rounded-full object-contain bg-pitch-950 p-0.5"
              />
            )}
          </div>

          {(match.venue?.name || match.toss?.winnerName) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              {match.venue?.name && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-turf-400" aria-hidden="true" />
                  {match.venue.name}
                  {match.venue.city ? `, ${match.venue.city}` : ''}
                </span>
              )}
              {match.toss?.winnerName && (
                <span>
                  Toss: {match.toss.winnerName}
                  {match.toss.elected ? ` elected to ${match.toss.elected}` : ''}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-4 text-right">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Run Rate
            </p>
            <p className="font-mono text-lg font-bold text-turf-400">
              {Number(match.runRate || 0).toFixed(2)}
            </p>
          </div>
          <div className="h-8 w-px bg-pitch-700" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Current Over
            </p>
            <p className="font-mono text-lg font-bold text-white">
              Over {currentOverNumber}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            {match.category === 'upcoming' ? (
              <span className="text-sm font-bold uppercase tracking-wider text-sky-300">
                Match Scheduled
              </span>
            ) : (
              <span className="text-sm font-bold uppercase tracking-wider text-turf-400">
                {match.battingTeam} Batting
              </span>
            )}
            {match.note && (
              <span className="rounded bg-pitch-800 px-2 py-0.5 text-xs font-semibold text-amber-300 border border-pitch-700">
                {match.note}
              </span>
            )}
            {!match.note && match.innings === 2 && match.target && (
              <span className="rounded bg-pitch-800 px-2 py-0.5 text-xs font-semibold text-amber-300 border border-pitch-700">
                Target: {match.target}
              </span>
            )}
          </div>

          {match.category === 'upcoming' ? (
            <p className="mt-2 text-base font-semibold text-slate-200">
              Starts:{' '}
              {match.startingAt
                ? new Date(match.startingAt).toLocaleString()
                : 'TBD'}
            </p>
          ) : (
            <div className="mt-1 flex items-baseline gap-3">
              <span
                className="font-mono text-4xl font-extrabold tracking-tight text-white sm:text-5xl"
                aria-live="polite"
              >
                {match.runs}/{match.wickets}
              </span>
              <span className="font-mono text-lg font-semibold text-slate-300">
                ({match.overs} ov)
              </span>
            </div>
          )}

          {match.inningsList?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
              {match.inningsList.map((inn) => (
                <span key={inn.inning} className="font-mono">
                  Inn {inn.inning} ({inn.teamShortName}): {inn.score}/{inn.wickets} ({inn.overs} ov)
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-pitch-700/70 bg-pitch-950/60 px-3 py-2">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
              Striker
            </span>
            {match.striker ? (
              <div className="mt-0.5">
                <span className="block font-semibold text-white truncate">
                  {match.striker} *
                </span>
                {strikerStat && (
                  <span className="font-mono text-[10px] text-turf-400">
                    {strikerStat.runs} ({strikerStat.balls})
                  </span>
                )}
              </div>
            ) : (
              <span className="mt-0.5 block font-medium text-slate-500">
                Not available
              </span>
            )}
          </div>
          <div className="rounded-xl border border-pitch-700/70 bg-pitch-950/60 px-3 py-2">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
              Non-Striker
            </span>
            {match.nonStriker ? (
              <div className="mt-0.5">
                <span className="block font-semibold text-slate-200 truncate">
                  {match.nonStriker}
                </span>
                {nonStrikerStat && (
                  <span className="font-mono text-[10px] text-slate-400">
                    {nonStrikerStat.runs} ({nonStrikerStat.balls})
                  </span>
                )}
              </div>
            ) : (
              <span className="mt-0.5 block font-medium text-slate-500">
                Not available
              </span>
            )}
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl border border-pitch-700/70 bg-pitch-950/60 px-3 py-2">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400">
              Bowler
            </span>
            {match.currentBowler ? (
              <div className="mt-0.5">
                <span className="block font-semibold text-turf-400 truncate">
                  {match.currentBowler}
                </span>
                {bowlerStat && (
                  <span className="font-mono text-[10px] text-slate-400">
                    {bowlerStat.wickets}/{bowlerStat.runs} ({bowlerStat.overs})
                  </span>
                )}
              </div>
            ) : (
              <span className="mt-0.5 block font-medium text-slate-500">
                Not available
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-5 border-t border-pitch-700/60 pt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Activity className="h-3.5 w-3.5 text-turf-400" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recent Deliveries
            </span>
          </div>
          {recentBalls.length === 0 ? (
            <p className="text-xs text-slate-500">
              {match.category === 'upcoming'
                ? 'Match has not started yet.'
                : 'No ball-by-ball deliveries recorded for this match yet.'}
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2" role="list" aria-label="Recent balls">
              {recentBalls.map((ball) => (
                <span
                  key={ball.seq}
                  role="listitem"
                  title={`Over ${ball.over}.${ball.ballInOver} — ${ball.batsman}`}
                  className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg border px-2 font-mono text-xs transition-all ${getBallBadgeClasses(
                    ball
                  )}`}
                >
                  {ball.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {match.lastUpdatedAt && (
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Clock className="h-3 w-3 text-turf-400" aria-hidden="true" />
            <span>Updated {formatTime(match.lastUpdatedAt)}</span>
          </div>
        )}
      </div>
    </section>
  );
}
