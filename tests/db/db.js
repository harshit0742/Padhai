// A local Postgres (PGlite, running inside Node) set up like a Supabase project, with the real
// supabase/schema.sql loaded. Only what the schema needs is copied from Supabase: the anon and
// authenticated roles, auth.users, and auth.uid(), which reads the signed-in user from a setting.
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const SCHEMA = new URL('../../supabase/schema.sql', import.meta.url);

export const ALICE = '00000000-0000-4000-8000-00000000000a';
export const BOB = '00000000-0000-4000-8000-00000000000b';
export const CAROL = '00000000-0000-4000-8000-00000000000c';
export const DAVE = '00000000-0000-4000-8000-00000000000d';

export const readSchema = () => readFile(SCHEMA, 'utf8');

export const startDb = async () => {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant execute on function auth.uid() to anon, authenticated;
    insert into auth.users values ('${ALICE}', 'alice@example.com'), ('${BOB}', 'bob@example.com'),
      ('${CAROL}', 'carol@example.com'), ('${DAVE}', 'dave@example.com');
  `);
  await db.exec(await readSchema());
  return db;
};

/** Another account, as when someone signs up. */
export const addAuthUser = (db, id, email) => db.query('insert into auth.users values ($1, $2) on conflict do nothing', [id, email]);

/** Run as the database owner, the way Supabase's Table Editor would (for checking what's stored). */
export const asOwner = async (db, sql, params = []) => (await db.query(sql, params)).rows;

/**
 * Run one statement the way the browser would: as `authenticated` with that user's id, or as
 * `anon` when userId is null. A failure rolls the whole request back, as in Supabase.
 */
export const as = async (db, userId, sql, params = []) =>
  db.transaction(async tx => {
    await tx.query(`set local role ${userId ? 'authenticated' : 'anon'}`);
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? '']);
    const result = await tx.query(sql, params);
    return result.rows;
  });

/** Call a padhai_ function and return its single value. */
export const call = async (db, userId, fn, args = []) => {
  const placeholders = args.map((_, index) => `$${index + 1}`).join(', ');
  const [row] = await as(db, userId, `select public.${fn}(${placeholders}) as result`, args);
  return row.result;
};
