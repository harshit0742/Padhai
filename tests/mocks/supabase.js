// A pretend Supabase for browser tests: accounts (with email confirmation, like Padhai's real
// project) and the padhai_ functions from supabase/schema.sql.
// One server can be shared by several pages, so a test can play two devices on one account,
// or two friends. Sync (pull, push, unsave) is copied here in JavaScript, so tests can look at
// `saves`. Every other padhai_ function (friends) runs the real schema.sql in PGlite, a local
// Postgres started on the first such call, so the browser tests check the real privacy rules.
//
//   const server = fakeSupabase();
//   await server.attach(page);                 // config.js points at it, requests go to it
//   server.addUser('a@b.co', 'password1');     // a confirmed account
//   await page.goto(server.confirmLink('a@b.co'));   // as if the email link was clicked

import { addAuthUser, as, startDb } from '../db/db.js';

export const SUPABASE_URL = 'https://padhai-test.supabase.co';
/** The id of the nth account made on a fake server (1, 2, …), a uuid like Supabase's. */
export const userId = n => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
export const SUPABASE_KEY = 'sb_publishable_test';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
};

export const fakeSupabase = () => {
  const users = new Map(); // email → { id, email, password, confirmed }
  const access = new Map(); // access token → user id
  const refresh = new Map(); // refresh token → user id
  const saves = new Map(); // user id → { data, rev, at }
  const calls = [];
  let counter = 0;
  let down = false;
  let database = null;

  // The real schema, started once per fake server, with every account so far in auth.users
  const db = async () => {
    database ??= startDb();
    const ready = await database;
    for (const user of users.values()) await addAuthUser(ready, user.id, user.email);
    return ready;
  };
  const runSql = async (uid, name, args) => {
    const names = Object.keys(args);
    const sql = `select public.${name}(${names.map((key, index) => `${key} => $${index + 1}`).join(', ')}) as result`;
    const [row] = await as(await db(), uid, sql, names.map(key => args[key]));
    return row.result;
  };

  const userById = id => [...users.values()].find(user => user.id === id);
  const issue = user => {
    counter += 1;
    const tokens = { access_token: `access-${counter}`, refresh_token: `refresh-${counter}`, expires_in: 3600, token_type: 'bearer' };
    access.set(tokens.access_token, user.id);
    refresh.set(tokens.refresh_token, user.id);
    return { ...tokens, user: { id: user.id, email: user.email } };
  };

  const json = (status, body) => ({ status, headers: { ...CORS, 'Content-Type': 'application/json' }, body: body === undefined ? '' : JSON.stringify(body) });
  const authError = (status, error_code, msg) => json(status, { code: status, error_code, msg });

  const signedIn = request => {
    const token = (request.headers().authorization ?? '').replace(/^Bearer /, '');
    return access.get(token) ?? null;
  };

  const rpcs = {
    padhai_pull: (uid, { p_rev }) => {
      const row = saves.get(uid);
      if (!row) return { rev: 0 };
      return { rev: row.rev, at: row.at, data: row.rev === p_rev ? null : row.data };
    },
    padhai_push: (uid, { p_data, p_rev }) => {
      if (!p_data || typeof p_data !== 'object' || Array.isArray(p_data)) throw new Error('That save is not valid');
      const row = saves.get(uid);
      if (!p_rev) {
        if (!row) {
          saves.set(uid, { data: p_data, rev: 1, at: new Date().toISOString() });
          return { ok: true, rev: 1 };
        }
      } else if (row && row.rev === p_rev) {
        saves.set(uid, { data: p_data, rev: row.rev + 1, at: new Date().toISOString() });
        return { ok: true, rev: row.rev + 1 };
      }
      if (!row) return { ok: false, rev: 0, removed: true };
      return { ok: false, rev: row.rev, at: row.at, data: row.data };
    },
    padhai_unsave: uid => {
      saves.delete(uid);
      return null;
    },
  };

  const handle = async request => {
    if (request.method() === 'OPTIONS') return { status: 204, headers: CORS, body: '' };
    const url = new URL(request.url());
    const path = url.pathname;
    const body = request.postData() ? JSON.parse(request.postData()) : {};
    calls.push({ method: request.method(), path: path + url.search, body, auth: request.headers().authorization ?? '' });
    if (down) return json(503, { message: 'Service unavailable' });

    if (path === '/auth/v1/signup') {
      const existing = users.get(body.email);
      if (existing?.confirmed) return json(200, { id: 'obfuscated', email: body.email });
      if (String(body.password ?? '').length < 6) return authError(422, 'weak_password', 'Password should be at least 6 characters.');
      users.set(body.email, { id: existing?.id ?? userId(users.size + 1), email: body.email, password: body.password, confirmed: false, redirectTo: url.searchParams.get('redirect_to') });
      return json(200, { id: users.get(body.email).id, email: body.email, confirmation_sent_at: new Date().toISOString() });
    }
    if (path === '/auth/v1/recover') {
      // Like Supabase: the same answer whether or not the account exists
      if (users.has(body.email)) users.get(body.email).resetAsked = true;
      return json(200, {});
    }
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') {
      const user = users.get(body.email);
      if (!user || user.password !== body.password) return authError(400, 'invalid_credentials', 'Invalid login credentials');
      if (!user.confirmed) return authError(400, 'email_not_confirmed', 'Email not confirmed');
      return json(200, issue(user));
    }
    if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const id = refresh.get(body.refresh_token);
      if (!id) return authError(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      refresh.delete(body.refresh_token); // each refresh token works once
      return json(200, issue(userById(id)));
    }
    if (path === '/auth/v1/user') {
      const id = signedIn(request);
      if (!id) return authError(401, 'bad_jwt', 'invalid JWT');
      const user = userById(id);
      if (request.method() === 'PUT') {
        if (body.password === user.password) return authError(422, 'same_password', 'New password should be different from the old password.');
        user.password = body.password;
      }
      return json(200, { id: user.id, email: user.email });
    }
    if (path === '/auth/v1/logout') {
      const token = (request.headers().authorization ?? '').replace(/^Bearer /, '');
      access.delete(token);
      return json(204);
    }
    const rpc = path.match(/^\/rest\/v1\/rpc\/(padhai_\w+)$/);
    if (rpc) {
      const token = (request.headers().authorization ?? '').replace(/^Bearer /, '');
      if (token && token !== SUPABASE_KEY && !access.has(token)) return json(401, { code: 'PGRST303', message: 'JWT expired' });
      const uid = access.get(token);
      if (!uid) return json(400, { code: 'P0001', message: 'Please sign in' });
      try {
        return json(200, rpcs[rpc[1]] ? rpcs[rpc[1]](uid, body) : await runSql(uid, rpc[1], body));
      } catch (error) {
        return json(400, { code: error.code ?? 'P0001', message: error.message });
      }
    }
    return json(404, { message: `No fake for ${request.method()} ${path}` });
  };

  return {
    calls,
    saves,
    users,
    /** A confirmed account, ready to sign in to. */
    addUser: (email, password) => {
      users.set(email, { id: userId(users.size + 1), email, password, confirmed: true });
    },
    /** The address a confirmation email's link lands on: the app, with tokens in the #hash. */
    confirmLink: email => {
      const user = users.get(email);
      user.confirmed = true;
      const tokens = issue(user);
      return `/#access_token=${tokens.access_token}&expires_at=${Math.floor(Date.now() / 1000) + 3600}&expires_in=3600&refresh_token=${tokens.refresh_token}&token_type=bearer&type=signup`;
    },
    /** The address a password-reset email's link lands on. */
    recoveryLink: email => {
      const tokens = issue(users.get(email));
      return `/#access_token=${tokens.access_token}&expires_in=3600&refresh_token=${tokens.refresh_token}&token_type=bearer&type=recovery`;
    },
    /** Every access token stops working, as when a laptop sleeps past the hour. */
    expireAccessTokens: () => access.clear(),
    /** Every refresh token stops working too, as when the account signs out everywhere. */
    revokeEverything: () => {
      access.clear();
      refresh.clear();
    },
    setDown: value => {
      down = value;
    },
    rpcCalls: name => calls.filter(call => call.path === `/rest/v1/rpc/${name}`),
    /** Run a padhai_ function as an account straight away, as their other device would. */
    callAs: (email, name, args = {}) => runSql(users.get(email).id, name, args),
    attach: async page => {
      await page.route('**/js/config.js', route =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `export const SUPABASE_URL = '${SUPABASE_URL}';\nexport const SUPABASE_KEY = '${SUPABASE_KEY}';\nexport const GOOGLE_CLIENT_ID = '';\n`,
        }),
      );
      await page.route(`${SUPABASE_URL}/**`, async route => route.fulfill(await handle(route.request())));
    },
  };
};
