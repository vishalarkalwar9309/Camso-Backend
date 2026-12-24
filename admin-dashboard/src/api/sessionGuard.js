/**
 * admin-dashboard/src/api/sessionGuard.js
 *
 * 1. What this file does:
 *    Helper managing admin refresh tokens, session re-verification on page load
 *    via GET /admin-auth/me, and server-side token revocation on logout.
 * 2. Overall design:
 *    Wraps existing api.js without altering Login.jsx or its hardcoded test flow.
 * 3. Elements in the file:
 *    - getRefreshToken / setRefreshToken
 *    - verifyCurrentSession(): validates token against /admin-auth/me
 *    - revokeCurrentSession(): posts refresh_token to /admin-auth/logout
 * 4. Final output of the file:
 *    Exported session lifecycle helpers consumed by AuthContext.jsx.
 */

import { api, getAuthToken } from './client';

const REFRESH_KEY = 'camso_admin_refresh_token';

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY) || '';
}

export function setRefreshToken(token) {
  if (token) {
    localStorage.setItem(REFRESH_KEY, token);
  } else {
    localStorage.removeItem(REFRESH_KEY);
  }
}

export async function verifyCurrentSession() {
  if (!getAuthToken()) return null;
  const res = await api.get('/admin-auth/me');
  return res.data?.admin || res.data?.user || res.data || null;
}

export async function revokeCurrentSession() {
  const refreshToken = getRefreshToken();
  setRefreshToken(null);
  if (!refreshToken) return;
  try {
    await api.post('/admin-auth/logout', { refresh_token: refreshToken });
  } catch {
    // Best-effort revocation; local session is still cleared.
  }
}
