import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export const SOCKET_BASE_URL =
  import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('krikbuzz_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authAPI = {
  signup: (payload) => api.post('/auth/signup', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  me: (signal) => api.get('/auth/me', { signal }).then((r) => r.data),
};

export const matchAPI = {
  getMatches: (signal) => api.get('/matches', { signal }).then((r) => r.data),
  getMatch: (matchId, signal) =>
    api.get(`/matches/${matchId}`, { signal }).then((r) => r.data),
  getBalls: (matchId, since, signal) =>
    api
      .get(`/matches/${matchId}/balls`, {
        params: since !== undefined ? { since } : {},
        signal,
      })
      .then((r) => r.data),
  getLeaderboard: (matchId, signal) =>
    api.get(`/matches/${matchId}/leaderboard`, { signal }).then((r) => r.data),
  getMyPredictions: (matchId, signal) =>
    api.get(`/matches/${matchId}/predictions/me`, { signal }).then((r) => r.data),
  submitPrediction: (matchId, payload) =>
    api.post(`/matches/${matchId}/predictions`, payload).then((r) => r.data),
  getChat: (matchId, signal) =>
    api.get(`/matches/${matchId}/chat`, { signal }).then((r) => r.data),
  sendChat: (matchId, text) =>
    api.post(`/matches/${matchId}/chat`, { text }).then((r) => r.data),
  askMatch: (matchId, question, history = []) =>
    api.post(`/matches/${matchId}/ask`, { question, history }).then((r) => r.data),
};

export default api;
