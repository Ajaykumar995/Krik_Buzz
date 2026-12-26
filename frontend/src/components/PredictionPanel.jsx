import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Target, Lock, CheckCircle2 } from 'lucide-react';
import { matchAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const BUCKETS = [
  { id: '0-5', label: '0–5 Runs', desc: 'Tight over' },
  { id: '6-10', label: '6–10 Runs', desc: 'Balanced' },
  { id: '11+', label: '11+ Runs', desc: 'Big over' },
];

export default function PredictionPanel({ matchId, match, onPredictionSubmitted }) {
  const { isAuthenticated } = useAuth();
  const [myPredictions, setMyPredictions] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Target the upcoming over: if legalBalls == 0 and no balls bowled yet, over 0; otherwise currentOver + 1
  const currentOver = Math.floor((match?.legalBalls || 0) / 6);
  const targetOver =
    match?.legalBalls === 0 && match?.currentSeq === 0
      ? 0
      : Math.min((match?.maxOvers || 20) - 1, currentOver + 1);
  const targetInnings = match?.innings || 1;

  useEffect(() => {
    if (!isAuthenticated || !matchId) {
      setMyPredictions([]);
      return undefined;
    }
    const controller = new AbortController();
    matchAPI
      .getMyPredictions(matchId, controller.signal)
      .then((data) => setMyPredictions(data.predictions || []))
      .catch(() => {});
    return () => controller.abort();
  }, [matchId, isAuthenticated, currentOver]);

  const existingForTarget = myPredictions.find(
    (p) => p.innings === targetInnings && p.over === targetOver
  );

  const handlePredict = async (bucket) => {
    if (!isAuthenticated || submitting) return;
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const data = await matchAPI.submitPrediction(matchId, {
        innings: targetInnings,
        over: targetOver,
        bucket,
      });
      setMyPredictions((prev) => [data.prediction, ...prev]);
      setSuccessMsg(`Locked in ${bucket} for Over ${targetOver + 1}!`);
      onPredictionSubmitted?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not submit prediction');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Next-over predictions"
      className="rounded-2xl border border-pitch-700/80 bg-pitch-900 p-5 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-pitch-700/60 pb-3">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-turf-400" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Next-Over Prediction
          </h2>
        </div>
        <span className="rounded-md bg-pitch-800 px-2 py-0.5 font-mono text-xs font-semibold text-turf-400 border border-pitch-700">
          Inn {targetInnings} • Over {targetOver + 1}
        </span>
      </div>

      <p className="mt-3 text-xs text-slate-400">
        Predict total runs in Over {targetOver + 1}. Exact match: <strong className="text-turf-400">10 pts</strong>, adjacent: <strong className="text-slate-200">3 pts</strong>.
      </p>

      {!isAuthenticated ? (
        <div className="mt-4 rounded-xl border border-pitch-700 bg-pitch-950/60 p-4 text-center">
          <p className="text-xs text-slate-300">Log in to lock in your over prediction.</p>
          <Link
            to="/login"
            className="mt-2.5 inline-block rounded-lg bg-turf-500 px-4 py-1.5 text-xs font-bold text-pitch-950 hover:bg-turf-400"
          >
            Login to Predict
          </Link>
        </div>
      ) : existingForTarget ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-turf-500/30 bg-turf-500/10 p-3.5 text-xs text-turf-300">
          <Lock className="h-4 w-4 shrink-0 text-turf-400" aria-hidden="true" />
          <span>
            Locked <strong className="text-white">{existingForTarget.bucket}</strong> for Over{' '}
            {targetOver + 1}. Scoring happens automatically when the over ends.
          </span>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {BUCKETS.map((b) => (
            <button
              key={b.id}
              type="button"
              disabled={submitting}
              onClick={() => handlePredict(b.id)}
              className="flex flex-col items-center rounded-xl border border-pitch-700 bg-pitch-850 px-2 py-3 text-center transition hover:border-turf-500 hover:bg-pitch-800 focus:outline-none focus:ring-2 focus:ring-turf-500 disabled:opacity-50"
            >
              <span className="font-mono text-sm font-bold text-white">{b.id}</span>
              <span className="mt-0.5 text-[10px] text-slate-400">{b.desc}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-xs font-medium text-rose-400">
          {error}
        </p>
      )}
      {successMsg && (
        <p role="status" className="mt-3 flex items-center gap-1.5 text-xs font-medium text-turf-400">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {successMsg}
        </p>
      )}

      {myPredictions.length > 0 && (
        <div className="mt-4 border-t border-pitch-700/60 pt-3">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Your Recent Picks
          </h3>
          <div className="space-y-1.5 max-h-28 overflow-y-auto">
            {myPredictions.slice(0, 4).map((p) => (
              <div
                key={p._id}
                className="flex items-center justify-between rounded-lg bg-pitch-950/60 px-2.5 py-1.5 text-xs"
              >
                <span className="text-slate-300">
                  Inn {p.innings} Ov {p.over + 1}: <strong className="text-white">{p.bucket}</strong>
                </span>
                {p.scored ? (
                  <span
                    className={`font-mono font-bold ${
                      p.points === 10
                        ? 'text-turf-400'
                        : p.points === 3
                        ? 'text-amber-300'
                        : 'text-slate-500'
                    }`}
                  >
                    +{p.points} pts ({p.actualRuns}r)
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">Pending</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
