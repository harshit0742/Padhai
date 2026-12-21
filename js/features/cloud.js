/* ---------- cloud: talking to Supabase (accounts and the padhai_ functions) ---------- */
// Plain fetch calls, no SDK. Only the project URL and the *publishable* key are used here;
// the access token in the session proves who is asking. The session stays on this device.
// Every failure becomes a CloudError whose message is a plain sentence to show the student.
import { SUPABASE_KEY, SUPABASE_URL } from '../config.js';
import { errorMessage, needsRefresh, readAuthHash, readSession, sessionFrom } from '../auth.js';

export const SESSION_KEY = 'padhai-v2-session';

export class CloudError extends Error {
  constructor(message, { status = 0, offline = false } = {}) {
    super(message);
    this.name = 'CloudError';
    this.status = status;
    this.offline = offline;
  }
}

/** Accounts work only once the Supabase URL and publishable key are in config.js. */
export const cloudReady = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

const readStored = () => {
  try {
    return readSession(localStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
};

let session = readStored();

export const currentUser = () => session?.user ?? null;

/** Save or clear the session and tell the app (the top bar and Settings redraw). */
const setSession = next => {
  const changedUser = (session?.user.id ?? null) !== (next?.user.id ?? null);
  session = next;
  try {
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage full or blocked: the session still works until the tab closes
  }
  if (changedUser) window.dispatchEvent(new Event('padhai:auth'));
};

// Another tab signed in or out: follow it
window.addEventListener('storage', event => {
  if (event.key !== SESSION_KEY) return;
  const next = readStored();
  const changedUser = (session?.user.id ?? null) !== (next?.user.id ?? null);
  session = next;
  if (changedUser) window.dispatchEvent(new Event('padhai:auth'));
});

const OFFLINE = 'You’re offline. Padhai keeps everything on this device and syncs when you’re back online.';

/** One request to Supabase. Returns the parsed answer, or throws a CloudError. */
const send = async (path, { method = 'POST', body, token } = {}) => {
  if (!cloudReady()) throw new CloudError('Accounts aren’t set up on this copy of Padhai yet.');
  if (navigator.onLine === false) throw new CloudError(OFFLINE, { offline: true });
  let response;
  try {
    response = await fetch(`${SUPABASE_URL}${path}`, {
      method,
      headers: {
        apikey: SUPABASE_KEY,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new CloudError('Couldn’t reach Padhai’s server. Check your connection and try again.', { offline: true });
  }
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) throw new CloudError(errorMessage(response.status, data), { status: response.status });
  return data;
};

/** Where links in Supabase's emails bring the student back to: this page, without a #route. */
const returnAddress = () => `${location.origin}${location.pathname}`;

export const signIn = async (email, password) => {
  const body = await send('/auth/v1/token?grant_type=password', { body: { email: email.trim(), password } });
  const next = sessionFrom(body, Date.now());
  if (!next) throw new CloudError(errorMessage(500, null));
  setSession(next);
  return next.user;
};

/**
 * Create an account. With email confirmation on (Padhai's setting) there's no session yet:
 * returns { confirm: true } and the student signs in from the link in the email.
 */
export const signUp = async (email, password) => {
  const body = await send(`/auth/v1/signup?redirect_to=${encodeURIComponent(returnAddress())}`, { body: { email: email.trim(), password } });
  const next = sessionFrom(body, Date.now());
  if (next) {
    setSession(next);
    return { confirm: false };
  }
  return { confirm: true };
};

let refreshing = null;

/** Swap the refresh token for a new access token. Signs out if the account no longer accepts it. */
const refreshSession = () => {
  // Two requests at once share one refresh, since each refresh token works only once
  refreshing ??= (async () => {
    const old = session;
    if (!old) throw new CloudError(errorMessage(401, null), { status: 401 });
    try {
      const body = await send('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: old.refresh } });
      const next = sessionFrom(body, Date.now(), body?.user ?? old.user);
      if (!next) throw new CloudError(errorMessage(401, null), { status: 401 });
      setSession(next);
    } catch (error) {
      // Offline or the server is down: keep the session and try again later
      if (error.offline || error.status >= 500 || error.status === 429) throw error;
      setSession(null);
      throw new CloudError(errorMessage(401, null), { status: 401 });
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
};

const freshToken = async () => {
  if (!session) throw new CloudError(errorMessage(401, null), { status: 401 });
  if (needsRefresh(session, Date.now())) await refreshSession();
  return session.access;
};

/** Call one of the padhai_ functions in supabase/schema.sql. */
export const rpc = async (name, args = {}) => {
  const token = await freshToken();
  try {
    return await send(`/rest/v1/rpc/${name}`, { body: args, token });
  } catch (error) {
    // The token ran out early (a sleeping laptop): refresh once and try again
    if (error.status !== 401) throw error;
    await refreshSession();
    return send(`/rest/v1/rpc/${name}`, { body: args, token: session.access });
  }
};

/** Sign out on this device. Telling Supabase is a courtesy: offline, the device still signs out. */
export const signOut = async () => {
  const token = session?.access;
  setSession(null);
  if (!token) return;
  try {
    await send('/auth/v1/logout', { token });
  } catch {
    // Nothing to do: the token simply runs out within the hour
  }
};

/** Email a link to choose a new password. Supabase answers the same whether or not the account exists. */
export const recoverPassword = async email => {
  await send(`/auth/v1/recover?redirect_to=${encodeURIComponent(returnAddress())}`, { body: { email: email.trim() } });
};

export const changePassword = async password => {
  const token = await freshToken();
  await send('/auth/v1/user', { method: 'PUT', body: { password }, token });
};

/**
 * After a confirmation link: take the session from the address and tidy the address back to
 * #home, so the router never sees the tokens. Call before the first render.
 * Returns null (nothing there), { error } or a promise-backed { type, done }.
 */
export const takeAuthFromAddress = () => {
  const found = readAuthHash(location.hash);
  if (!found) return null;
  history.replaceState(null, '', `${location.pathname}${location.search}#home`);
  if (found.error) return { error: found.error };
  const done = (async () => {
    const user = await send('/auth/v1/user', { method: 'GET', token: found.body.access_token });
    const next = sessionFrom(found.body, Date.now(), user);
    if (!next) throw new CloudError('That email link didn’t work. Sign in, or ask for a new link.');
    setSession(next);
    return next.user;
  })();
  return { type: found.type, done };
};
