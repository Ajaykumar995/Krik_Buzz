import { Link, useLocation } from 'react-router-dom';
import { LogOut, User, LogIn, UserPlus, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

function CricketBattingLogo() {
  return (
    <svg
      viewBox="0 0 40 40"
      className="h-9 w-9 shrink-0"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="kbBadgeGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#047857" />
        </linearGradient>
      </defs>
      {/* Badge container */}
      <rect width="40" height="40" rx="11" fill="url(#kbBadgeGrad)" />
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="10"
        stroke="white"
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      {/* Subtle stumps */}
      <path
        d="M11 31V21M13.5 31V21M16 31V21M10.5 20.5H16.5"
        stroke="#06281e"
        strokeOpacity="0.45"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {/* Batter helmet & head */}
      <circle cx="20.5" cy="11.5" r="2.7" fill="#ffffff" />
      <path
        d="M18 11.5H23.8"
        stroke="#064e3b"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {/* Batter torso & legs in batting stance */}
      <path
        d="M20 14.5L18.5 22L15.5 30.5M18.5 22L22.5 30.5"
        stroke="#ffffff"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Arms & swinging cricket bat */}
      <path
        d="M19.5 16L24.5 18.5"
        stroke="#ffffff"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M24 18L31.5 11.5"
        stroke="#fef08a"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M24 18L26.2 16.1"
        stroke="#064e3b"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Shot arc & cricket ball */}
      <path
        d="M28 19C30.5 17 32.5 15 33.5 12"
        stroke="#ffffff"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeDasharray="2 2"
        strokeLinecap="round"
      />
      <circle cx="32.5" cy="9.5" r="2.2" fill="#f43f5e" stroke="#ffffff" strokeWidth="0.9" />
    </svg>
  );
}

export default function Navbar({ connected, reconnecting }) {
  const { user, isAuthenticated, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();

  return (
    <header className="sticky top-0 z-30 border-b border-pitch-700/70 bg-pitch-950/90 backdrop-blur-md transition-colors">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-turf-500 rounded-xl px-1 group"
          aria-label="Krikbuzz Live Home"
        >
          <div className="transition-transform duration-200 group-hover:scale-105">
            <CricketBattingLogo />
          </div>
          <div className="flex items-center">
            <span className="text-lg font-extrabold tracking-tight text-white">
              KRIK<span className="text-turf-400">BUZZ</span>
            </span>
            <span className="ml-2 hidden rounded-md bg-turf-500/15 border border-turf-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-turf-400 sm:inline-block">
              Live
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-2.5">
          {location.pathname === '/' && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                connected
                  ? 'border-turf-500/30 bg-turf-500/10 text-turf-400'
                  : reconnecting
                  ? 'border-amber-500/30 bg-amber-500/10 text-amber-500 dark:text-amber-300'
                  : 'border-pitch-700 bg-pitch-850 text-slate-400'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connected
                    ? 'bg-turf-400 animate-pulse'
                    : reconnecting
                    ? 'bg-amber-400 animate-ping'
                    : 'bg-slate-500'
                }`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {connected ? 'Live Socket' : reconnecting ? 'Reconnecting...' : 'Connecting'}
              </span>
            </div>
          )}

          {/* Light / Dark Mode Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-pitch-700 bg-pitch-850 text-slate-300 transition hover:border-turf-500/60 hover:text-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-500"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
            )}
          </button>

          {isAuthenticated ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-lg border border-pitch-700 bg-pitch-850 px-2.5 py-1.5 text-xs text-slate-200">
                <User className="h-3.5 w-3.5 text-turf-400" aria-hidden="true" />
                <span className="max-w-[110px] truncate font-medium">{user?.name}</span>
                {user?.role === 'admin' && (
                  <span className="rounded bg-amber-500/20 px-1 text-[10px] font-bold uppercase text-amber-400">
                    Admin
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={logout}
                className="flex items-center gap-1 rounded-lg border border-pitch-700 bg-pitch-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-400 focus:outline-none focus:ring-2 focus:ring-turf-500"
                aria-label="Log out"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <nav className="flex items-center gap-2" aria-label="Authentication">
              <Link
                to="/login"
                className="flex items-center gap-1.5 rounded-lg border border-pitch-700 bg-pitch-850 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-turf-500/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-turf-500"
              >
                <LogIn className="h-3.5 w-3.5 text-turf-400" aria-hidden="true" />
                Login
              </Link>
              <Link
                to="/signup"
                className="flex items-center gap-1.5 rounded-lg bg-turf-500 px-3 py-1.5 text-xs font-bold text-pitch-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Up
              </Link>
            </nav>
          )}
        </div>
      </div>
    </header>
  );
}
