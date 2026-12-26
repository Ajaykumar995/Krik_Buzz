import { useState, useRef, useEffect } from 'react';
import { Bot, Send, Search, ExternalLink, Clock, RotateCcw, Mic, MicOff } from 'lucide-react';
import { matchAPI } from '../services/api';
import { formatTime } from '../utils/formatters';

const QUICK_QUESTIONS = [
  'Who is the top scorer?',
  'Who are the captains and playing XI?',
  'What are the current ICC Test rankings?',
  'How does DLS method work?',
];

export default function AskMatchPanel({ matchId }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    setMessages([]);
    setError('');
  }, [matchId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, loading]);

  const ask = async (qText) => {
    const trimmed = qText.trim();
    if (!trimmed || loading || !matchId) return;

    setError('');
    setLoading(true);
    setQuestion('');

    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
    ]);

    try {
      const data = await matchAPI.askMatch(matchId, trimmed, historyPayload);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          sources: data.sources || [],
          lastUpdatedAt: data.lastUpdatedAt || null,
          usedWebSearch: Boolean(data.usedWebSearch),
        },
      ]);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not get an answer right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    ask(question);
  };

  const toggleVoice = () => {
    if (!speechSupported) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setQuestion(transcript);
        ask(transcript);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <section
      aria-label="Ask the Match AI"
      className="rounded-2xl border border-pitch-700/80 bg-pitch-900 p-5 shadow-lg"
    >
      <div className="flex items-center justify-between border-b border-pitch-700/60 pb-3">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-turf-400" aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Ask Krikbuzz AI
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-turf-500/10 border border-turf-500/30 px-2 py-0.5 text-[10px] font-semibold text-turf-400">
            Live DB + Web Search
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Clear conversation"
              className="rounded-lg p-1 text-slate-400 hover:bg-pitch-850 hover:text-white transition"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => ask(q)}
            className="rounded-full border border-pitch-700 bg-pitch-850 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-turf-500/60 hover:text-white focus:outline-none focus:ring-2 focus:ring-turf-500 disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {messages.length > 0 && (
        <div
          ref={scrollRef}
          aria-live="polite"
          className="mt-3.5 max-h-72 overflow-y-auto space-y-3 rounded-xl border border-pitch-800 bg-pitch-950/60 p-3"
        >
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-xl px-3.5 py-2.5 text-xs ${
                msg.role === 'user'
                  ? 'ml-6 bg-pitch-800/80 border border-pitch-700 text-white'
                  : 'mr-2 bg-pitch-900 border border-turf-500/25 text-slate-200'
              }`}
            >
              <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

              {msg.role === 'assistant' &&
                (msg.sources?.length > 0 || msg.lastUpdatedAt) && (
                  <div className="mt-2.5 border-t border-pitch-800 pt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {msg.sources?.map((src, idx) =>
                        src.url ? (
                          <a
                            key={`${src.url}-${idx}`}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded bg-pitch-850 border border-pitch-700 px-1.5 py-0.5 text-turf-400 hover:border-turf-500 transition"
                          >
                            <span className="max-w-[160px] truncate">{src.title}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <span
                            key={`src-${idx}`}
                            className="rounded bg-pitch-850 border border-pitch-700 px-1.5 py-0.5 text-slate-300"
                          >
                            {src.title}
                          </span>
                        )
                      )}
                    </div>
                    {msg.lastUpdatedAt && (
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                        {formatTime(msg.lastUpdatedAt)}
                      </span>
                    )}
                  </div>
                )}
            </div>
          ))}

          {loading && (
            <div className="mr-2 rounded-xl bg-pitch-900 border border-pitch-800 px-3.5 py-2.5 text-xs italic text-slate-400 animate-pulse">
              Searching live match data &amp; cricket sources...
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-3 flex items-center gap-2">
        <label htmlFor="ask-match-input" className="sr-only">
          Ask any cricket question
        </label>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
            aria-hidden="true"
          />
          <input
            id="ask-match-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask anything: match stats, playing XI, ICC rankings, rules..."
            className="w-full rounded-xl border border-pitch-700 bg-pitch-950 pl-8 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-turf-500 focus:outline-none focus:ring-1 focus:ring-turf-500"
          />
        </div>
        {speechSupported && (
          <button
            type="button"
            onClick={toggleVoice}
            disabled={loading}
            aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
            title={listening ? 'Listening... click to stop' : 'Voice Ask the Match'}
            className={`inline-flex items-center justify-center rounded-xl border px-2.5 py-2 transition focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-40 ${
              listening
                ? 'border-rose-500 bg-rose-500/20 text-rose-400 animate-pulse'
                : 'border-pitch-700 bg-pitch-850 text-slate-300 hover:border-turf-500 hover:text-turf-400'
            }`}
          >
            {listening ? (
              <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        )}
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Ask AI"
          className="inline-flex items-center justify-center rounded-xl bg-turf-500 px-3.5 py-2 text-xs font-bold text-pitch-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </form>

      {messages.length === 0 && loading && (
        <p className="mt-3 text-xs italic text-slate-400">
          Searching live match data &amp; cricket sources...
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2.5 text-xs text-rose-400">
          {error}
        </p>
      )}
    </section>
  );
}
