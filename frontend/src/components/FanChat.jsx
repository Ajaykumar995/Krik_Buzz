import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { matchAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatTime } from '../utils/formatters';

export default function FanChat({ matchId, messages, onMessageSent }) {
  const { isAuthenticated } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || !isAuthenticated) return;

    setError('');
    setSending(true);
    try {
      const data = await matchAPI.sendChat(matchId, trimmed);
      setText('');
      if (data?.message) {
        onMessageSent?.(data.message);
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to send message';
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Realtime fan chat"
      className="flex flex-col rounded-2xl border border-pitch-700/80 bg-pitch-900 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-pitch-700/60 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-turf-400" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Fan Chat
          </h2>
        </div>
        <span className="text-[11px] text-slate-400">AI Moderated</span>
      </div>

      <div
        ref={listRef}
        className="h-64 overflow-y-auto space-y-2.5 p-4"
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="py-12 text-center text-xs text-slate-500">
            No messages yet. Start the conversation!
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg._id}
              className="rounded-xl border border-pitch-800/80 bg-pitch-950/60 px-3 py-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-turf-400">
                  {msg.userName}
                  {msg.userRole === 'admin' && (
                    <span className="ml-1.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                      Admin
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-slate-500">
                  {formatTime(msg.createdAt)}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-200 break-words">
                {msg.text}
              </p>
            </div>
          ))
        )}
      </div>

      <div className="border-t border-pitch-700/60 p-3.5">
        {error && (
          <div
            role="alert"
            className="mb-2.5 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300"
          >
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {isAuthenticated ? (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <label htmlFor="fan-chat-input" className="sr-only">
              Send a chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={500}
              placeholder="Cheer for your team..."
              className="flex-1 rounded-xl border border-pitch-700 bg-pitch-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-turf-500 focus:outline-none focus:ring-1 focus:ring-turf-500"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="inline-flex items-center justify-center rounded-xl bg-turf-500 p-2 text-pitch-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-40"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        ) : (
          <p className="text-center text-xs text-slate-400">
            <Link to="/login" className="font-semibold text-turf-400 hover:underline">
              Log in
            </Link>{' '}
            to join the live fan chat.
          </p>
        )}
      </div>
    </section>
  );
}
