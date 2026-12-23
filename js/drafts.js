/* ---------- drafts: what you typed in a window you closed without saving (pure, no DOM) ----------
   Kept on this device only, under padhai-v2-drafts, one draft per kind of window
   (a new task, a new exam, a new note). A draft without a title isn't worth keeping. */

export const DRAFTS_KEY = 'padhai-v2-drafts';
export const DRAFT_DAYS = 14;
export const MAX_DRAFTS = 10;
const MAX_VALUE = 2000;
const DAY_MS = 24 * 60 * 60 * 1000;
const NAME = /^[a-zA-Z][\w-]{0,30}$/;

/** Only string values with sensible names, each capped. */
export const cleanValues = values => {
  const clean = {};
  if (!values || typeof values !== 'object') return clean;
  for (const [name, value] of Object.entries(values)) {
    if (!NAME.test(name) || typeof value !== 'string') continue;
    clean[name] = value.slice(0, MAX_VALUE);
  }
  return clean;
};

/** A draft counts once its title has something in it. */
export const worthKeeping = values => Boolean(String(values?.title ?? '').trim());

/** The saved drafts, without broken or old ones: { [key]: { values, at } }. */
export const readDrafts = (raw, now = Date.now()) => {
  let saved = raw;
  if (typeof raw === 'string') {
    try {
      saved = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  const kept = Object.entries(saved)
    .filter(([key, draft]) => NAME.test(key) && draft && typeof draft === 'object')
    .map(([key, draft]) => [key, { values: cleanValues(draft.values), at: Number(draft.at) }])
    .filter(([, draft]) => Number.isFinite(draft.at) && draft.at <= now + DAY_MS && now - draft.at <= DRAFT_DAYS * DAY_MS && worthKeeping(draft.values))
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX_DRAFTS);
  return Object.fromEntries(kept);
};

/** The drafts with this one saved, or removed when there's nothing worth keeping. */
export const putDraft = (drafts, key, values, now = Date.now()) => {
  const next = { ...drafts };
  const clean = cleanValues(values);
  if (worthKeeping(clean)) next[key] = { values: clean, at: now };
  else delete next[key];
  return readDrafts(next, now);
};

/** The drafts without this one. */
export const dropDraft = (drafts, key) => {
  const next = { ...drafts };
  delete next[key];
  return next;
};
