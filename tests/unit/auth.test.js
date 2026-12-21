import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkCredentials, errorMessage, needsRefresh, readAuthHash, readSession, sessionFrom } from '../../js/auth.js';

const NOW = Date.UTC(2026, 11, 16, 4, 30);
const TOKEN = { access_token: 'a1', refresh_token: 'r1', expires_in: 3600, user: { id: 'u1', email: 'harshit@example.com' } };

test('a session from the token answer, with its expiry time', () => {
  assert.deepEqual(sessionFrom(TOKEN, NOW), { access: 'a1', refresh: 'r1', expiresAt: NOW + 3_600_000, user: { id: 'u1', email: 'harshit@example.com' } });
  // expires_at (seconds) wins over expires_in when Supabase sends both
  assert.equal(sessionFrom({ ...TOKEN, expires_at: 1_800_000_000 }, NOW).expiresAt, 1_800_000_000_000);
  assert.equal(sessionFrom({ ...TOKEN, access_token: '' }, NOW), null);
  assert.equal(sessionFrom({ ...TOKEN, user: null }, NOW), null);
  assert.equal(sessionFrom(null, NOW), null);
});

test('a saved session is read back, and a damaged one is ignored', () => {
  const session = sessionFrom(TOKEN, NOW);
  assert.deepEqual(readSession(JSON.stringify(session)), session);
  assert.equal(readSession(null), null);
  assert.equal(readSession('not json'), null);
  assert.equal(readSession(JSON.stringify({ ...session, refresh: 5 })), null);
  assert.equal(readSession(JSON.stringify({ ...session, expiresAt: 'soon' })), null);
});

test('a token is refreshed a minute before it runs out', () => {
  const session = sessionFrom(TOKEN, NOW);
  assert.equal(needsRefresh(session, NOW), false);
  assert.equal(needsRefresh(session, NOW + 3_540_001), true);
  assert.equal(needsRefresh(session, NOW + 4_000_000), true);
});

test('links from emails: a session, an error, or an ordinary page address', () => {
  const found = readAuthHash('#access_token=abc&expires_in=3600&refresh_token=def&token_type=bearer&type=signup');
  assert.deepEqual(found, { type: 'signup', body: { access_token: 'abc', refresh_token: 'def', expires_in: '3600', expires_at: null } });
  assert.match(readAuthHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid').error, /expired or was already used/);
  assert.match(readAuthHash('#error=server_error').error, /didn’t work/);
  assert.match(readAuthHash('#access_token=abc').error, /didn’t work/, 'no refresh token');
  assert.equal(readAuthHash('#tasks'), null);
  assert.equal(readAuthHash('#subject/ex-maths'), null);
  assert.equal(readAuthHash(''), null);
});

test('what was typed is checked before anything is sent', () => {
  assert.deepEqual(checkCredentials({ email: 'a@b.co', password: 'x' }), []);
  assert.deepEqual(checkCredentials({ email: 'nope', password: '' }).map(error => error.field), ['email', 'password']);
  assert.deepEqual(checkCredentials({ email: 'a@b.co', password: 'short' }, 'sign-up').map(error => error.field), ['password']);
  assert.deepEqual(checkCredentials({ email: 'a@b.co', password: 'long enough' }, 'sign-up'), []);
  assert.deepEqual(checkCredentials({ password: '1234567' }, 'password').map(error => error.field), ['password']);
  assert.deepEqual(checkCredentials({ password: '12345678' }, 'password'), []);
});

test('Supabase errors become plain sentences', () => {
  assert.match(errorMessage(400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }), /don’t match/);
  assert.match(errorMessage(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' }), /don’t match/);
  assert.match(errorMessage(400, { error_code: 'email_not_confirmed' }), /Confirm your email first/);
  assert.match(errorMessage(422, { error_code: 'user_already_exists' }), /Sign in instead/);
  assert.match(errorMessage(422, { error_code: 'weak_password' }), /stronger password/);
  assert.match(errorMessage(429, {}), /Wait a minute/);
  assert.match(errorMessage(400, { code: 'P0001', message: 'Please sign in' }), /signed out/);
  assert.match(errorMessage(400, { code: 'P0001', message: 'There is too much data to save' }), /too big/);
  assert.match(errorMessage(503, null), /isn’t answering/);
  assert.match(errorMessage(400, { message: 'something odd' }), /Something went wrong/);
  // A friends function's own sentence is shown as it is; database errors are not
  assert.equal(errorMessage(400, { code: 'P0001', message: 'That handle is taken. Try another one.' }), 'That handle is taken. Try another one.');
  assert.match(errorMessage(400, { code: '23505', message: 'duplicate key value violates unique constraint.' }), /Something went wrong/);
});
