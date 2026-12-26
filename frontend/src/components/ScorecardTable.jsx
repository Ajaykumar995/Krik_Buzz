import { useState } from 'react';
import { ClipboardList } from 'lucide-react';

export default function ScorecardTable({ match }) {
  const [tab, setTab] = useState('batting');

  if (!match) return null;

  const batting = match.battingStats || [];
  const bowling = match.bowlingStats || [];

  if (batting.length === 0 && bowling.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Official Match Scorecard"
      className="rounded-2xl border border-pitch-700/80 bg-pitch-900 shadow-lg overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-pitch-700/60 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-turf-400" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Match Scorecard
          </h2>
        </div>

        <div className="flex rounded-lg border border-pitch-700 bg-pitch-950 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('batting')}
            className={`rounded-md px-3 py-1 font-semibold transition ${
              tab === 'batting'
                ? 'bg-turf-500 text-pitch-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Batting ({batting.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('bowling')}
            className={`rounded-md px-3 py-1 font-semibold transition ${
              tab === 'bowling'
                ? 'bg-turf-500 text-pitch-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Bowling ({bowling.length})
          </button>
        </div>
      </div>

      <div className="max-h-80 overflow-x-auto overflow-y-auto">
        {tab === 'batting' ? (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-pitch-950 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Batter</th>
                <th className="px-2 py-2.5">Inn</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">B</th>
                <th className="px-2 py-2.5 text-right">4s</th>
                <th className="px-2 py-2.5 text-right">6s</th>
                <th className="px-4 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pitch-800/80">
              {batting.map((b, idx) => (
                <tr key={`${b.scoreboard}-${b.playerId || idx}`} className="hover:bg-pitch-850/40">
                  <td className="px-4 py-2 font-medium text-white">
                    {b.name}
                    {b.active && (
                      <span className="ml-1.5 text-turf-400 font-bold">*</span>
                    )}
                  </td>
                  <td className="px-2 py-2 font-mono text-[10px] text-slate-400">
                    {b.scoreboard}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-white">
                    {b.runs}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-slate-300">
                    {b.balls}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-slate-400">
                    {b.fours}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-slate-400">
                    {b.sixes}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-slate-300">
                    {Number(b.strikeRate || 0).toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-pitch-950 text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Bowler</th>
                <th className="px-2 py-2.5">Inn</th>
                <th className="px-3 py-2.5 text-right">O</th>
                <th className="px-2 py-2.5 text-right">M</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">W</th>
                <th className="px-4 py-2.5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pitch-800/80">
              {bowling.map((bw, idx) => (
                <tr key={`${bw.scoreboard}-${bw.playerId || idx}`} className="hover:bg-pitch-850/40">
                  <td className="px-4 py-2 font-medium text-white">
                    {bw.name}
                    {bw.active && (
                      <span className="ml-1.5 text-turf-400 font-bold">*</span>
                    )}
                  </td>
                  <td className="px-2 py-2 font-mono text-[10px] text-slate-400">
                    {bw.scoreboard}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-slate-300">
                    {bw.overs}
                  </td>
                  <td className="px-2 py-2 text-right font-mono text-slate-400">
                    {bw.maidens}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-slate-300">
                    {bw.runs}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-bold text-turf-400">
                    {bw.wickets}
                  </td>
                  <td className="px-4 py-2 text-right font-mono text-slate-300">
                    {Number(bw.economy || 0).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
