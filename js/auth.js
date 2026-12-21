/* ---------- auth: sessions, links from emails, and friendly error messages ---------- */
// Pure logic with no DOM or network access, unit-tested in tests/unit/auth.test.js.
// A session is { access, refresh, expiresAt (ms), user: { id, email } }. It lives on this
// device only (padhai-v2-session) and is never part of the synced save.

export const MIN_PASSWORD = 8;
// Refresh a minute before the access token runs out, so a request never carries a stale one
export const REFRESH_EARLY_MS = 60_000;

const isText = value => typeof value === 'string' && value.length > 0;

/** A session from Supabase's token answer, or null if anything is missing. */
export const sessionFrom = (body, now, user = body?.user) => {
  if (!isText(body?.access_token) || !isText(body?.refresh_token) || !isText(user?.id)) return null;
  const expiresAt = Number(body.expires_at) > 0 ? Number(body.expires_at) * 1000 : now + (Number(body.expires_in) || 3600) * 1000;
  return { access: body.access_token, refresh: body.refresh_token, expiresAt, user: { id: user.id, email: String(user.email ?? '') } };
};

/** The saved session, or null when there is none or it's damaged. */
export const readSession = raw => {
  try {
    const session = JSON.parse(raw);
    if (!isText(session?.access) || !isText(session?.refresh) || !Number.isFinite(session?.expiresAt) || !isText(session?.user?.id)) return null;
    return { access: session.access, refresh: session.refresh, expiresAt: session.expiresAt, user: { id: session.user.id, email: String(session.user.email ?? '') } };
  } catch {
    return null;
  }
};

export const needsRefresh = (session, now) => session.expiresAt - now < REFRESH_EARLY_MS;

/**
 * Read what a link from a Supabase email left in the address:
 *   #access_token=…&refresh_token=…&expires_in=3600&type=signup  → { type, body }
 *   #error=access_denied&error_code=otp_expired&error_description=… → { error }
 * Anything else (an ordinary page address like #tasks) → null.
 */
export const readAuthHash = hash => {
  const text = String(hash ?? '').replace(/^#/, '');
  if (!/(^|&)(access_token|error|error_code)=/.test(text)) return null;
  const params = new URLSearchParams(text);
  if (params.get('error') || params.get('error_code')) {
    const code = params.get('error_code') ?? '';
    return { error: code === 'otp_expired' ? 'That email link has expired or was already used. Sign in, or ask for a new link.' : 'That email link didn’t work. Sign in, or ask for a new link.' };
  }
  const body = { access_token: params.get('access_token'), refresh_token: params.get('refresh_token'), expires_in: params.get('expires_in'), expires_at: params.get('expires_at') };
  if (!isText(body.access_token) || !isText(body.refresh_token)) return { error: 'That email link didn’t work. Sign in, or ask for a new link.' };
  return { type: params.get('type') ?? '', body };
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Problems with what was typed, before anything is sent: [{ field, message }]. */
export const checkCredentials = ({ email, password }, mode = 'sign-in') => {
  const errors = [];
  if (!EMAIL.test(String(email ?? '').trim())) errors.push({ field: 'email', message: 'Type your email address, like name@example.com.' });
  if (mode === 'sign-up' || mode === 'password') {
    if (String(password ?? '').length < MIN_PASSWORD) errors.push({ field: 'password', message: `Choose a password of at least ${MIN_PASSWORD} characters.` });
  } else if (!password) errors.push({ field: 'password', message: 'Type your password.' });
  return mode === 'password' ? errors.filter(error => error.field === 'password') : errors;
};

/**
 * One plain sentence for a failed request. `body` is whatever Supabase answered: the auth
 * server sends { error_code, msg } (or the older { error, error_description }), and a
 * padhai_ function sends { code, message } with the text it raised.
 */
export const errorMessage = (status, body) => {
  const code = String(body?.error_code ?? body?.error ?? '');
  const text = String(body?.msg ?? body?.error_description ?? body?.message ?? '');
  if (code === 'invalid_credentials' || code === 'invalid_grant' || /invalid login credentials/i.test(text)) {
    return 'That email and password don’t match. Check them and try again, or create an account.';
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(text)) return 'Confirm your email first: open the link we sent you, then sign in.';
  if (code === 'user_already_exists' || /already registered/i.test(text)) return 'There’s already an account with that email. Sign in instead.';
  if (code === 'weak_password' || /password should be/i.test(text)) return `Choose a stronger password: at least ${MIN_PASSWORD} characters, not a common one.`;
  if (code === 'same_password') return 'That’s already your password. Choose a different one.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || status === 429) return 'Too many tries just now. Wait a minute, then try again.';
  if (text === 'Please sign in' || status === 401 || code === 'refresh_token_not_found' || code === 'session_not_found') return 'You’ve been signed out. Sign in again to keep syncing.';
  if (text === 'There is too much data to save') return 'Your data is too big to save to your account. Remove some long notes or old items, then try again.';
  if (status >= 500) return 'Padhai’s server isn’t answering right now. Try again in a minute.';
  // A padhai_ function refused with its own plain sentence (raise exception in schema.sql)
  if (body?.code === 'P0001' && /[.!?]$/.test(text) && text.length <= 200) return text;
  return 'Something went wrong. Try again, and if it keeps happening, sign out and back in.';
};
