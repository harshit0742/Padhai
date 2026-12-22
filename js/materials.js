/* ---------- materials: notes, resources (links) and books ---------- */
// No DOM. Checks what the student types, and keeps links safe: only http and https
// addresses are ever saved, so a link can never run code when it's opened.
import { plainLines } from './blocks.js';

export const MAX_NOTES = 500;
export const MAX_NOTE_TITLE = 100;
export const MAX_NOTE_BODY = 20_000;
export const MAX_RESOURCES = 500;
export const MAX_RESOURCE_TITLE = 120;
export const MAX_URL = 2000;
export const MAX_BOOKS = 300;
export const MAX_BOOK_TEXT = 120;

export const RESOURCE_KINDS = [
  { id: 'video', label: 'Video' },
  { id: 'pdf', label: 'PDF' },
  { id: 'site', label: 'Website' },
  { id: 'other', label: 'Other' },
];
export const BOOK_STATUSES = [
  { id: 'reading', label: 'Reading' },
  { id: 'want', label: 'Want to read' },
  { id: 'done', label: 'Finished' },
];

/* ---------- notes ---------- */

export const makeNote = (values, id, today) => ({
  id,
  subjectId: values.subjectId || null,
  title: String(values.title ?? '').trim().slice(0, MAX_NOTE_TITLE),
  body: String(values.body ?? '').slice(0, MAX_NOTE_BODY),
  updated: values.updated ?? today,
});

/** A note's name for lists: its title, or the start of its first line. */
export const noteTitle = note => note.title || plainLines(note.body).map(line => line.trim()).find(Boolean)?.slice(0, 60) || 'Untitled note';

/** The first ~140 characters after the title, on one line. */
export const excerpt = note => plainText(note.body).slice(0, 140);

/** A note's words on one line, without the block marks (# - [ ] > ---). */
export const plainText = text => plainLines(text).join(' ').replace(/\s+/g, ' ').trim();

/* ---------- resources ---------- */

/**
 * A safe web address, or null. A bare 'nptel.ac.in/course' gets https:// in front.
 * Anything that isn't http(s) after that (javascript:, data:, file:) is refused.
 */
export const safeUrl = text => {
  let value = String(text ?? '').trim();
  if (!value || value.length > MAX_URL || /\s/.test(value)) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value.replace(/^\/+/, '')}`;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname.includes('.') && url.hostname !== 'localhost') return null;
    return url.href;
  } catch {
    return null;
  }
};

/** 'www.youtube.com' → 'youtube.com', for showing where a link goes. */
export const hostOf = url => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** A sensible kind from the address: videos from video sites, PDFs by file name. */
export const guessKind = url => {
  const host = hostOf(url);
  if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(host)) return 'video';
  try {
    if (/\.pdf$/i.test(new URL(url).pathname)) return 'pdf';
  } catch {
    return 'other';
  }
  return 'site';
};

export const makeResource = (values, id) => {
  const url = safeUrl(values.url);
  return {
    id,
    subjectId: values.subjectId || null,
    url: url ?? '',
    title: String(values.title ?? '').trim().slice(0, MAX_RESOURCE_TITLE) || (url ? hostOf(url) : ''),
    kind: RESOURCE_KINDS.some(kind => kind.id === values.kind) ? values.kind : url ? guessKind(url) : 'other',
  };
};

export const checkResource = (resource, typedUrl) =>
  resource.url ? [] : [{ field: 'url', message: String(typedUrl ?? '').trim() ? 'That isn’t a web address Padhai can open. Paste a link that starts with https://' : 'Paste the link, like https://www.youtube.com/watch?v=…' }];

/* ---------- books ---------- */

export const MAX_BOOK_PAGES = 20_000;

/** A whole number of pages from a form value: null when blank or not a positive number. */
const wholePages = value => {
  const number = Math.round(Number(value));
  return String(value ?? '').trim() !== '' && Number.isFinite(number) && number > 0 ? Math.min(number, MAX_BOOK_PAGES) : null;
};

export const makeBook = (values, id) => {
  const pages = wholePages(values.pages);
  const page = wholePages(values.page) ?? 0;
  return {
    id,
    title: String(values.title ?? '').trim().slice(0, MAX_BOOK_TEXT),
    author: String(values.author ?? '').trim().slice(0, MAX_BOOK_TEXT),
    subjectId: values.subjectId || null,
    status: BOOK_STATUSES.some(status => status.id === values.status) ? values.status : 'want',
    pages,
    page: pages ? Math.min(page, pages) : page,
  };
};

/** How far through a book, 0–100 (a finished book is 100; unknown length is 0). */
export const bookPercent = book => {
  if (book.status === 'done') return 100;
  return book.pages ? Math.round((Math.min(book.page ?? 0, book.pages) / book.pages) * 100) : 0;
};

export const checkBook = book => (book.title ? [] : [{ field: 'title', message: 'Write the book’s title.' }]);

/** How many books have each status: { reading, want, done }. */
export const bookCounts = books => Object.fromEntries(BOOK_STATUSES.map(status => [status.id, (books ?? []).filter(book => book.status === status.id).length]));
