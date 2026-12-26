import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-pitch-950 text-slate-100 flex flex-col">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-pitch-700/80 bg-pitch-900 p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-2.5 mb-2">
            <LogIn className="h-5 w-5 text-turf-400" aria-hidden="true" />
            <h1 className="text-xl font-bold text-white">Welcome Back</h1>
          </div>
          <p className="text-xs text-slate-400 mb-6">
            Sign in to predict overs, climb the leaderboard, and join fan chat.
          </p>

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-pitch-700 bg-pitch-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-turf-500 focus:outline-none focus:ring-1 focus:ring-turf-500"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-pitch-700 bg-pitch-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-turf-500 focus:outline-none focus:ring-1 focus:ring-turf-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-turf-500 py-2.5 text-sm font-bold text-pitch-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-400">
            Don&apos;t have an account?{' '}
            <Link to="/signup" className="font-semibold text-turf-400 hover:underline">
              Create one
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
