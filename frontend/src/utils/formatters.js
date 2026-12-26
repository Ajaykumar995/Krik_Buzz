export function getBallBadgeClasses(ball) {
  if (!ball) return 'bg-pitch-800 text-slate-300 border-pitch-700';
  if (ball.isWicket) {
    return 'bg-rose-500/20 text-rose-400 border-rose-500/40 font-bold';
  }
  if (ball.boundaryType === '6') {
    return 'bg-turf-500 text-pitch-950 border-turf-400 font-extrabold shadow-sm shadow-turf-500/30';
  }
  if (ball.boundaryType === '4') {
    return 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50 font-bold';
  }
  if (ball.extraType === 'wide' || ball.extraType === 'noball') {
    return 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-semibold';
  }
  if (ball.runs === 0) {
    return 'bg-pitch-800 text-slate-400 border-pitch-700';
  }
  return 'bg-pitch-700/70 text-slate-100 border-pitch-700 font-medium';
}

export function formatTime(isoString) {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
