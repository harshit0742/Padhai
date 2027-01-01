/* ---------- templates: build, check, pack and add a template (pure, no DOM) ----------
   A template is a term's subjects with their chapters, topics and marking schemes, and nothing
   personal: no marks, targets, progress, dates or notes. It travels inside a link, after the #
   (browsers never send that part to a server), or as a small .json file. Either can come from
   anyone, so readTemplate() rebuilds it from known fields only, each checked and capped. */
import { parseChapters } from './chapters.js';
import { DEFAULT_SCHEME, MAX_FORMULA, MAX_PARTS, adoptScheme, checkScheme, schemeLibrary } from './marks.js';
import { routeQuery, withoutQuery } from './invite.js';

export const MAX_TEMPLATE_SUBJECTS = 12;
export const MAX_TEMPLATE_NAME = 60;
export const MAX_TEMPLATE_ABOUT = 200;
/** Over this many characters, some chat apps may cut a link, so a file is suggested instead. */
export const LONG_LINK = 2000;
const MAX_LINK = 60_000;
const MAX_TEXT = 300_000; // unpacked, so a tiny link can't swell into something huge
const MAX_SYLLABUS = 60_000;
const HUES = 6;
const MAX_GRADES = 20;

const NOT_ONE = 'That isn’t a Padhai template. Ask for the link or file again.';

/** One line of plain text from anything: control characters and extra spaces go, and it's capped. */
const line = (value, max) => (typeof value === 'string' ? value.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max).trim() : '');
const number = value => (typeof value === 'number' && Number.isFinite(value) ? value : NaN);
const list = value => (Array.isArray(value) ? value : []);

// ---------- marking schemes ----------
/** A scheme rebuilt from known fields, or null when it can't work. Exams get new ids (p1, p2, …). */
const readScheme = raw => {
  if (!raw || typeof raw !== 'object') return null;
  const scheme = {
    name: line(raw.name, 60),
    mode: raw.mode === 'formula' ? 'formula' : 'weighted',
    formula: line(raw.formula, MAX_FORMULA),
    note: line(raw.note, 400),
    parts: list(raw.parts).slice(0, MAX_PARTS).map((part, index) => ({
      id: `p${index + 1}`,
      name: line(part?.name, 40),
      max: number(part?.max),
      weight: number(part?.weight),
      key: line(part?.key, 40) || `E${index + 1}`,
    })),
    grades: list(raw.grades).slice(0, MAX_GRADES)
      .map(grade => ({ letter: line(grade?.letter, 8), min: number(grade?.min), points: number(grade?.points) }))
      .filter(grade => grade.letter && grade.min >= 0 && grade.min <= 100 && Number.isFinite(grade.points))
      .sort((a, b) => b.min - a.min),
  };
  // A formula scheme may have no weights; they aren't used there
  if (scheme.mode === 'formula') for (const part of scheme.parts) if (!(part.weight >= 0)) part.weight = 0;
  return checkScheme(scheme).length ? null : scheme;
};

/** Two schemes that mark the same way have the same print, whatever their ids and notes. */
export const schemePrint = scheme => {
  const clean = readScheme(scheme);
  return clean && JSON.stringify({ ...clean, note: '' });
};

/** The id of a scheme in this save that marks the same way, adding it when there isn't one. */
const schemeFor = (state, scheme, makeId) => {
  const wanted = scheme && schemePrint(scheme);
  if (!wanted) return adoptScheme(state, DEFAULT_SCHEME) ?? state.schemes[0].id;
  const same = state.schemes.find(item => schemePrint(item) === wanted);
  if (same) return same.id;
  const fromLibrary = schemeLibrary().find(item => schemePrint(item) === wanted);
  if (fromLibrary && !state.schemes.some(item => item.id === fromLibrary.id)) return adoptScheme(state, fromLibrary.id);
  const id = makeId();
  state.schemes.push({ id, ...structuredClone(scheme) });
  return id;
};

// ---------- reading ----------
/** { template } rebuilt from safe fields only, or { error } with a sentence to show. */
export const readTemplate = raw => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: NOT_ONE };
  const schemes = [];
  const schemeIds = new Map(); // the id written in the template → its place in `schemes`
  for (const item of list(raw.schemes).slice(0, MAX_TEMPLATE_SUBJECTS)) {
    const scheme = readScheme(item);
    if (!scheme || typeof item.id !== 'string' || schemeIds.has(item.id)) continue;
    const id = `s${schemes.length + 1}`;
    schemeIds.set(item.id, id);
    schemes.push({ id, ...scheme });
  }
  const subjects = list(raw.subjects).slice(0, MAX_TEMPLATE_SUBJECTS).flatMap((item, index) => {
    const name = line(item?.name, 80);
    if (!name) return [];
    const credits = number(item.credits);
    return [{
      name,
      hue: Number.isInteger(item.hue) && item.hue >= 0 && item.hue < HUES ? item.hue : index % HUES,
      credits: credits >= 0 && credits <= 40 ? credits : null,
      schemeId: schemeIds.get(item.schemeId) ?? null,
      chapters: typeof item.chapters === 'string' ? item.chapters.slice(0, MAX_SYLLABUS) : '',
    }];
  });
  if (!subjects.length) return { error: NOT_ONE };
  const kind = raw.term?.kind === 'gpa' ? 'gpa' : 'pct';
  const target = number(raw.term?.target);
  const name = line(raw.name, MAX_TEMPLATE_NAME) || subjects[0].name.slice(0, MAX_TEMPLATE_NAME);
  return {
    template: {
      name,
      about: line(raw.about, MAX_TEMPLATE_ABOUT),
      term: { name: line(raw.term?.name, 60) || name, kind, target: target >= 0 && target <= (kind === 'gpa' ? 10 : 100) ? target : kind === 'gpa' ? 8 : 75 },
      schemes,
      subjects,
    },
  };
};

/** One subject's chapters for showing: [{ title, topics: [title] }]. */
export const outline = subject =>
  parseChapters(subject.chapters, () => '').chapters.map(chapter => ({ title: chapter.title, topics: chapter.topics.map(topic => topic.title) }));

export const countsOf = subjects => {
  const chapters = subjects.flatMap(outline);
  return { subjects: subjects.length, chapters: chapters.length, topics: chapters.reduce((sum, chapter) => sum + chapter.topics.length, 0) };
};

/** '3 subjects, 54 chapters, 205 topics' */
export const countsText = counts =>
  ['subject', 'chapter', 'topic']
    .map(word => [counts[`${word}s`], word])
    .filter(([count]) => count > 0)
    .map(([count, word]) => `${count} ${word}${count === 1 ? '' : 's'}`)
    .join(', ');

// ---------- building ----------
const BULLETS = /^(?:[-–•*]\s*)+/;
/** A subject's chapters in the paste format. Status, dates, difficulty and notes are left behind. */
export const chaptersText = subject =>
  (subject.chapters ?? [])
    .flatMap(chapter => {
      const title = line(chapter.title, 120).replace(BULLETS, '');
      const topics = (chapter.topics ?? []).map(topic => line(topic.title, 120).replace(BULLETS, '')).filter(Boolean);
      return title || topics.length ? [title || 'General', ...topics.map(topic => `- ${topic}`)] : [];
    })
    .join('\n');

/** A template from some of a save's subjects. Only the fields named here can ever be shared. */
export const makeTemplate = (state, { subjectIds, name, about }) => {
  const subjects = state.subjects.filter(subject => subjectIds.includes(subject.id));
  const used = state.schemes.filter(scheme => subjects.some(subject => subject.schemeId === scheme.id));
  const term = state.terms.find(item => item.id === subjects[0]?.termId);
  return readTemplate({
    name,
    about,
    term: { name, kind: term?.kind },
    schemes: used,
    subjects: subjects.map(subject => ({ name: subject.name, hue: subject.hue, credits: subject.credits, schemeId: subject.schemeId, chapters: chaptersText(subject) })),
  });
};

// ---------- adding ----------
/**
 * Add a template's subjects to a state (pure apart from makeId). `picked` holds the places of the
 * subjects to add; `termId` is a term that's already there, or null for a new one named after the template.
 * Returns the new subjects too, in the template's order, so their source can be remembered.
 */
export const applyTemplate = (state, template, { picked, termId = null, makeId }) => {
  const chosen = template.subjects.filter((subject, index) => picked.includes(index));
  let term = state.terms.find(item => item.id === termId);
  if (!term) {
    // An empty only term (a fresh start) is used rather than left behind empty
    term = state.terms.length === 1 && !state.subjects.some(subject => subject.termId === state.terms[0].id) ? state.terms[0] : null;
    if (!term) {
      term = { id: makeId() };
      state.terms.push(term);
    }
    Object.assign(term, template.term);
  }
  state.prefs.termId = term.id;
  const ids = new Map();
  const subjects = [];
  for (const subject of chosen) {
    if (!ids.has(subject.schemeId)) ids.set(subject.schemeId, schemeFor(state, withoutId(template.schemes.find(item => item.id === subject.schemeId)), makeId));
    subjects.push({
      id: makeId(), termId: term.id, schemeId: ids.get(subject.schemeId), name: subject.name, hue: subject.hue, credits: subject.credits,
      target: term.kind === 'pct' ? term.target : 75, scores: {}, scoreDates: {}, chapters: parseChapters(subject.chapters, makeId).chapters, from: null,
    });
  }
  state.subjects.push(...subjects);
  return { termId: term.id, added: chosen.length, subjects };
};
const withoutId = scheme => {
  if (!scheme) return null;
  const { id, ...rest } = scheme;
  return rest;
};

// ---------- publishing (Explore) ----------
export const TEMPLATE_KINDS = [
  { id: 'school', label: 'School' },
  { id: 'college', label: 'College' },
  { id: 'exam', label: 'Entrance exam' },
  { id: 'other', label: 'Other' },
];
export const kindLabel = id => TEMPLATE_KINDS.find(kind => kind.id === id)?.label ?? 'Other';

const ADDRESSES = [
  /https?:\/\/[^\s"\\]+|www\.[^\s"\\]+/i,
  /[a-z0-9-]+\.(?:com|org|xyz|ly|gg)(?![a-z0-9])/i,
  /[a-z0-9-]+\.(?:me|in|io|co|app|link|net|site|shop|info|live|online|page|dev|be)\/[a-z0-9]/i,
  /[a-z0-9-]{3,}\.in(?![A-Za-z0-9])/,
];
/** The first web address in a text, or ''. Published templates can't hold any, which stops most spam.
    pd_address() in supabase/schema.sql has the same rules and is the one that decides. */
export const webAddress = text => ADDRESSES.map(rule => String(text ?? '').match(rule)?.[0]).find(Boolean) ?? '';

/** What goes to the server for a template. A scheme's note is left out if it names a website, as CA's does. */
export const publishData = template => ({
  term: template.term,
  schemes: template.schemes.map(scheme => (webAddress(scheme.note) ? { ...scheme, note: '' } : scheme)),
  subjects: template.subjects,
});

/** A template's entry in Explore, rebuilt from safe fields, or null. */
export const readListing = raw => {
  if (!raw || typeof raw !== 'object' || typeof raw.code !== 'string' || !/^[A-Z0-9]{8}$/.test(raw.code)) return null;
  const name = line(raw.name, MAX_TEMPLATE_NAME);
  if (!name) return null;
  return {
    code: raw.code,
    name,
    about: line(raw.about, MAX_TEMPLATE_ABOUT),
    kind: TEMPLATE_KINDS.some(kind => kind.id === raw.kind) ? raw.kind : 'other',
    subjects: list(raw.subjects).slice(0, MAX_TEMPLATE_SUBJECTS).map(subject => line(subject, 80)).filter(Boolean),
    adds: Number.isInteger(raw.adds) && raw.adds > 0 ? raw.adds : 0,
    by: {
      id: typeof raw.by?.id === 'string' && /^[0-9a-f-]{36}$/i.test(raw.by.id) ? raw.by.id : '',
      name: line(raw.by?.name, 40) || 'Someone',
      handle: typeof raw.by?.handle === 'string' && /^[a-z0-9_]{3,20}$/.test(raw.by.handle) ? raw.by.handle : '',
    },
    likes: Number.isInteger(raw.likes) && raw.likes > 0 ? raw.likes : 0,
    liked: raw.liked === true,
    edited: line(raw.edited, 40),
    mine: raw.mine === true,
    hidden: raw.hidden === true,
  };
};
export const readListings = raw => list(raw).map(readListing).filter(Boolean);

/** { item, template } from an opened template, or { error }. */
export const readPublished = raw => {
  const item = readListing(raw);
  if (!item) return { error: 'Padhai couldn’t read that template. Try another one.' };
  const { template, error } = readTemplate({ ...raw.data, name: item.name, about: item.about });
  return error ? { error: 'Padhai couldn’t read that template. Try another one.' } : { item, template };
};

/** 'Physics, Chemistry, Maths and 2 more' */
export const subjectsText = (names, most = 4) =>
  names.length > most ? `${names.slice(0, most - 1).join(', ')} and ${names.length - most + 1} more` : names.join(', ');

export const addsText = count => (count ? `Added ${count === 1 ? 'once' : `${count} times`}` : 'Not added yet');

export const likesText = count => `${count} ${count === 1 ? 'like' : 'likes'}`;

// ---------- links and files ----------
const toBase64 = bytes => {
  let text = '';
  for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64 = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));

const collect = async (stream, limit) => {
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('Too big');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes;
};
const through = (bytes, step, limit) => collect(new Blob([bytes]).stream().pipeThrough(step), limit);

/** A template as text for a link: 'z' and squeezed, or 'j' and plain in an old browser. */
export const packTemplate = async template => {
  const bytes = new TextEncoder().encode(JSON.stringify(template));
  if (typeof CompressionStream === 'undefined') return `j${toBase64(bytes)}`;
  return `z${toBase64(await through(bytes, new CompressionStream('deflate'), MAX_TEXT))}`;
};

/** { template } or { error } from the text in a link. Never throws. */
export const unpackTemplate = async text => {
  const broken = { error: 'That template link is broken or was cut short. Ask for it again, or for the template as a file.' };
  if (typeof text !== 'string' || text.length > MAX_LINK || !/^[zj][\w-]+$/.test(text)) return broken;
  if (text[0] === 'z' && typeof DecompressionStream === 'undefined') return { error: 'This browser is too old to open template links. Update it, or ask for the template as a file.' };
  try {
    const bytes = fromBase64(text.slice(1));
    const plain = text[0] === 'z' ? await through(bytes, new DecompressionStream('deflate'), MAX_TEXT) : bytes;
    return readTemplate(JSON.parse(new TextDecoder().decode(plain)));
  } catch {
    return broken;
  }
};

/** The link to send. `base` is the site's address; anything after its # is dropped. */
export const templateUrl = (base, packed) => `${String(base).split('#')[0]}#templates?t=${packed}`;
/** A short link to a ready-made template. */
export const starterUrl = (base, id) => `${String(base).split('#')[0]}#templates?open=${encodeURIComponent(id)}`;

/** { packed } or { starter } from an address, or null. */
export const templateInAddress = (hash = '') => {
  if (!/^#\/?templates$/.test(withoutQuery(hash))) return null;
  const query = routeQuery(hash);
  if (query.has('t')) return { packed: query.get('t') };
  return query.has('open') ? { starter: query.get('open') } : null;
};

/** { name, text } for a download. */
export const templateFile = template => ({
  name: `padhai-template-${template.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'subjects'}.json`,
  text: JSON.stringify({ app: 'padhai', kind: 'template', template }, null, 2),
});

/** { template } or { error } from a file's text. */
export const readTemplateFile = text => {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return { error: 'That file is too big to be a Padhai template.' };
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON: refused below
  }
  if (parsed?.app === 'padhai' && parsed.kind === 'backup') return { error: 'That’s a backup, not a template. Open it in Settings, with Restore.' };
  if (parsed?.app !== 'padhai' || parsed.kind !== 'template') return { error: 'That file isn’t a Padhai template. Pick the .json file someone saved with Save as a file.' };
  return readTemplate(parsed.template);
};
