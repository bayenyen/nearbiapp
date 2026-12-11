import axios from 'axios';

const withApiPath = (url) => (url.endsWith('/api') ? url : `${url.replace(/\/+$/, '')}/api`);
const backendUrl = import.meta.env.VITE_API_URL || '';

// In production, requests stay on the site's own address and Vercel forwards
// them to Render (see vercel.json). That keeps the login cookie first-party,
// which iPhones require.
const baseURL = import.meta.env.PROD || !backendUrl ? '/api' : withApiPath(backendUrl);
// File uploads go straight to the backend: large videos would run into the
// forwarding proxy's limits. They authenticate with the bearer token.
const uploadBaseURL = backendUrl ? withApiPath(backendUrl) : baseURL;

const api = axios.create({
  baseURL,
  withCredentials: true, // send httpOnly cookies (accessToken/refreshToken)
  timeout: 70000, // a sleeping free server needs about a minute to wake
});

let accessToken = null;
export function setAccessToken(token) {
  accessToken = token;
}

const expiresSoon = (token) => {
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return exp * 1000 - Date.now() < 60000;
  } catch {
    return true;
  }
};

// Only one refresh may run at a time: the server treats a reused refresh token as theft.
let refreshing = null;
function refreshSession() {
  if (!refreshing) {
    refreshing = api
      .post('/auth/refresh')
      .then(({ data }) => {
        setAccessToken(data.accessToken);
        return data.accessToken;
      })
      .catch((error) => {
        setAccessToken(null);
        window.dispatchEvent(new CustomEvent('auth:logout'));
        throw error;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

api.interceptors.request.use(async (config) => {
  if (uploadBaseURL !== baseURL && config.data instanceof FormData) {
    config.baseURL = uploadBaseURL;
    config.withCredentials = false;
    // Get a valid token first, so a big file isn't sent twice.
    if (!accessToken || expiresSoon(accessToken)) await refreshSession();
  }
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

// Signing in or out must not trigger a refresh.
const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/code/resend', '/auth/logout', '/auth/refresh', '/auth/config', '/auth/google', '/auth/forgot-password', '/auth/reset-password'];

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    // Linking Google is an authenticated call, so it may refresh the session.
    const blocked = NO_REFRESH.some((route) => original?.url?.includes(route))
      && !original?.url?.includes('/auth/google/');

    if (error.response?.status !== 401 || !original || original._retry || blocked) {
      return Promise.reject(error);
    }
    original._retry = true;
    original.headers.Authorization = `Bearer ${await refreshSession()}`;
    return api(original);
  }
);

export default api;
