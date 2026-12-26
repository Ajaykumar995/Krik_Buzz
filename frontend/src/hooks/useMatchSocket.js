import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { SOCKET_BASE_URL } from '../services/api';

export function useMatchSocket(
  matchId,
  { onBall, onCommentary, onChatMessage, onLeaderboardUpdate, onMatchState }
) {
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const lastSeqRef = useRef(0);
  const socketRef = useRef(null);

  const callbacksRef = useRef({
    onBall,
    onCommentary,
    onChatMessage,
    onLeaderboardUpdate,
    onMatchState,
  });
  callbacksRef.current = {
    onBall,
    onCommentary,
    onChatMessage,
    onLeaderboardUpdate,
    onMatchState,
  };

  useEffect(() => {
    if (!matchId) {
      setConnected(false);
      setReconnecting(false);
      return undefined;
    }

    lastSeqRef.current = 0;

    const socket = io(SOCKET_BASE_URL, {
      path: '/ws',
      query: {
        matchId,
        since: '0',
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setReconnecting(false);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.io.on('reconnect_attempt', () => {
      setReconnecting(true);
      socket.io.opts.query = {
        matchId,
        since: String(lastSeqRef.current),
      };
    });

    socket.on('match:state', (payload) => {
      if (payload?.match) {
        if (payload.match.currentSeq > lastSeqRef.current) {
          lastSeqRef.current = payload.match.currentSeq;
        }
        callbacksRef.current.onMatchState?.(payload.match);
      }
    });

    socket.on('ball', (event) => {
      if (event?.seq && event.seq > lastSeqRef.current) {
        lastSeqRef.current = event.seq;
      }
      callbacksRef.current.onBall?.(event);
    });

    socket.on('ball:commentary', (event) => {
      callbacksRef.current.onCommentary?.(event);
    });

    socket.on('chat:message', (event) => {
      callbacksRef.current.onChatMessage?.(event?.message);
    });

    socket.on('leaderboard:update', (event) => {
      callbacksRef.current.onLeaderboardUpdate?.(event);
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setConnected(false);
      setReconnecting(false);
    };
  }, [matchId]);

  const setLastSeq = useCallback((seq) => {
    if (typeof seq === 'number' && seq > lastSeqRef.current) {
      lastSeqRef.current = seq;
    }
  }, []);

  return { connected, reconnecting, setLastSeq };
}
