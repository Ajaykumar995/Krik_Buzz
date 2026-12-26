import { Sparkles } from 'lucide-react';
import { getBallBadgeClasses } from '../utils/formatters';

export default function BallFeed({ balls, loading }) {
  const reversed = [...(balls || [])].sort((a, b) => b.seq - a.seq);

  return (
    <section
      aria-label="Ball-by-ball commentary feed"
      className="flex flex-col rounded-2xl border border-pitch-700/80 bg-pitch-900 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-pitch-700/60 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-turf-400" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Ball-by-Ball &amp; AI Commentary
          </h2>
        </div>
        <span className="text-xs font-mono text-slate-400">
          {reversed.length} deliveries
        </span>
      </div>

      <div className="max-h-[460px] overflow-y-auto divide-y divide-pitch-800/80 px-4 sm:px-5">
        {loading && reversed.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Loading live ball feed...
          </div>
        ) : reversed.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No deliveries bowled yet. Live balls will appear here automatically.
          </div>
        ) : (
          reversed.map((ball) => (
            <article
              key={ball.seq}
              className="py-3.5 flex items-start gap-3.5 transition-colors hover:bg-pitch-850/40"
            >
              <div className="flex flex-col items-center gap-1 pt-0.5">
                <span
                  className={`inline-flex h-8 min-w-[2.25rem] items-center justify-center rounded-lg border px-1.5 font-mono text-xs ${getBallBadgeClasses(
                    ball
                  )}`}
                >
                  {ball.label}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {ball.over}.{ball.ballInOver}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-200">
                    {ball.bowler} to {ball.batsman}
                    {ball.isWicket && (
                      <span className="ml-2 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-400">
                        OUT ({ball.wicketType})
                      </span>
                    )}
                  </p>
                  <span className="font-mono text-[11px] text-slate-400">
                    {ball.scoreSnapshot?.runs}/{ball.scoreSnapshot?.wickets} (
                    {ball.scoreSnapshot?.overs})
                  </span>
                </div>

                {ball.commentary ? (
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">
                    {ball.commentary}
                  </p>
                ) : ball.commentaryStatus === 'pending' ? (
                  <p className="mt-1 text-xs italic text-slate-500">
                    Generating AI commentary...
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-400">
                    {ball.runs} run{ball.runs === 1 ? '' : 's'} scored on this delivery.
                  </p>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
