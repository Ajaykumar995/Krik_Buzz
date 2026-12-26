import { Radio, Calendar, CheckCircle2 } from 'lucide-react';

function MatchCard({ match, isSelected, onSelect }) {
  const isLiveReal = match.isLive && match.category === 'live';

  return (
    <button
      type="button"
      onClick={() => onSelect(match.matchId)}
      className={`w-full text-left rounded-xl border p-3.5 transition-all focus:outline-none focus:ring-2 focus:ring-turf-500 ${
        isSelected
          ? 'border-turf-500 bg-pitch-850 shadow-md shadow-turf-500/10'
          : 'border-pitch-700/70 bg-pitch-900/80 hover:border-pitch-700 hover:bg-pitch-850/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          {match.leagueName || 'Cricket Match'}
        </span>
        {isLiveReal ? (
          <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 border border-rose-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-400">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
            LIVE
          </span>
        ) : match.category === 'upcoming' ? (
          <span className="rounded bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
            Upcoming
          </span>
        ) : (
          <span className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
            {match.matchStatusText || 'Result'}
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {match.teamA?.logo && (
              <img
                src={match.teamA.logo}
                alt=""
                className="h-5 w-5 rounded-full object-contain bg-pitch-950"
              />
            )}
            <span className="truncate text-xs font-bold text-white">
              {match.teamA?.shortName || match.teamA?.name}
            </span>
          </div>
          {match.inningsList?.find((i) => i.teamId === match.teamA?.id) && (
            <span className="font-mono text-xs font-semibold text-slate-200">
              {(() => {
                const inn = match.inningsList.find((i) => i.teamId === match.teamA.id);
                return `${inn.score}/${inn.wickets} (${inn.overs})`;
              })()}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {match.teamB?.logo && (
              <img
                src={match.teamB.logo}
                alt=""
                className="h-5 w-5 rounded-full object-contain bg-pitch-950"
              />
            )}
            <span className="truncate text-xs font-bold text-white">
              {match.teamB?.shortName || match.teamB?.name}
            </span>
          </div>
          {match.inningsList?.find((i) => i.teamId === match.teamB?.id) && (
            <span className="font-mono text-xs font-semibold text-slate-200">
              {(() => {
                const inn = match.inningsList.find((i) => i.teamId === match.teamB.id);
                return `${inn.score}/${inn.wickets} (${inn.overs})`;
              })()}
            </span>
          )}
        </div>
      </div>

      {match.note && (
        <p className="mt-2 truncate text-[11px] text-slate-400">{match.note}</p>
      )}
      {!match.note && match.category === 'upcoming' && match.startingAt && (
        <p className="mt-2 text-[11px] text-slate-400">
          Starts{' '}
          {new Date(match.startingAt).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      )}
    </button>
  );
}

export default function MatchSelector({ matches, selectedMatchId, onSelect }) {
  const liveMatches = matches.filter((m) => m.category === 'live');
  const upcomingMatches = matches.filter((m) => m.category === 'upcoming');
  const recentMatches = matches.filter((m) => m.category === 'recent');

  const sections = [
    {
      key: 'live',
      title: 'Live Matches',
      icon: Radio,
      items: liveMatches,
      empty: 'No live matches in play right now',
    },
    {
      key: 'upcoming',
      title: 'Upcoming Matches',
      icon: Calendar,
      items: upcomingMatches.slice(0, 4),
      empty: 'No upcoming fixtures available',
    },
    {
      key: 'recent',
      title: 'Recent Results',
      icon: CheckCircle2,
      items: recentMatches.slice(0, 4),
      empty: 'No recent results available',
    },
  ];

  return (
    <section aria-label="Match Centre Selector" className="mb-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {sections.map((sec) => {
          const Icon = sec.icon;
          return (
            <div
              key={sec.key}
              className="rounded-2xl border border-pitch-700/70 bg-pitch-900/60 p-3.5"
            >
              <div className="flex items-center justify-between mb-2.5 px-0.5">
                <div className="flex items-center gap-1.5">
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      sec.key === 'live' ? 'text-rose-400' : 'text-turf-400'
                    }`}
                    aria-hidden="true"
                  />
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-200">
                    {sec.title}
                  </h2>
                </div>
                <span className="font-mono text-[10px] text-slate-500">
                  {sec.items.length}
                </span>
              </div>

              {sec.items.length === 0 ? (
                <p className="py-5 text-center text-xs text-slate-500">{sec.empty}</p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                  {sec.items.map((m) => (
                    <MatchCard
                      key={m.matchId}
                      match={m}
                      isSelected={m.matchId === selectedMatchId}
                      onSelect={onSelect}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
