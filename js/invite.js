/* ---------- invite: links to a friend, a group or a published template (pure, no DOM) ----------
   A friend link is <site>#friends?add=<handle>, a group link <site>#groups?join=<code> and a
   template link <site>#templates?id=<code>.
   The link only fills in the window: the person who opens it still presses Send request or
   Join group themselves. Until they've signed in, the invite waits on their device. */
import { checkHandle, cleanHandle } from './social.js';
import { checkCode, cleanCode } from './groups.js';

export const INVITE_KEY = 'padhai-v2-invite';
export const INVITE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The part of an address after '?', as URLSearchParams: '#friends?add=riya' → add=riya. */
export const routeQuery = (hash = '') => {
  const at = String(hash).indexOf('?');
  return new URLSearchParams(at === -1 ? '' : String(hash).slice(at + 1));
};

/** The page address without its query: '#friends?add=riya' → '#friends'. */
export const withoutQuery = (hash = '') => String(hash).split('?')[0];

/** { kind: 'friend', value: handle }, { kind: 'group' or 'template', value: code } from an address, or null. */
export const readInvite = (hash = '') => {
  const page = withoutQuery(hash).replace(/^#\/?/, '');
  const query = routeQuery(hash);
  if (page === 'friends' && query.has('add')) {
    const handle = cleanHandle(query.get('add'));
    return checkHandle(handle) ? null : { kind: 'friend', value: handle };
  }
  if (page === 'groups' && query.has('join')) {
    const code = cleanCode(query.get('join'));
    return checkCode(code) ? null : { kind: 'group', value: code };
  }
  if (page === 'templates' && query.has('id')) {
    const code = cleanCode(query.get('id'));
    return checkCode(code) ? null : { kind: 'template', value: code };
  }
  return null;
};

/** The link to send. `base` is the site's address without a hash, e.g. https://you.github.io/Padhai/. */
export const inviteUrl = (base, { kind, value }) => {
  const site = String(base).split('#')[0];
  if (kind === 'template') return `${site}#templates?id=${encodeURIComponent(value)}`;
  return kind === 'friend' ? `${site}#friends?add=${encodeURIComponent(value)}` : `${site}#groups?join=${encodeURIComponent(value)}`;
};

/** The message that goes with the link. `name` (a person's, or the template's) and `group` are plain text (escape before HTML). */
export const inviteMessage = ({ kind, name, group }) =>
  kind === 'template'
    ? `“${name}” is a template on Padhai. Open this link to look inside and add it:`
    : kind === 'friend'
    ? `${name ? `${name} wants` : 'I want'} to study together on Padhai. Open this link to add ${name ? 'them' : 'me'} as a friend:`
    : `Join ${group ? `“${group}”` : 'my study group'} on Padhai. Open this link to see the group and join:`;

/** A saved invite, if it's real and under 7 days old; otherwise null. */
export const readPending = (raw, now = Date.now()) => {
  let saved = raw;
  if (typeof raw === 'string') {
    try {
      saved = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!saved || typeof saved !== 'object') return null;
  const at = Number(saved.at);
  if (!Number.isFinite(at) || at > now + DAY_MS || now - at > INVITE_DAYS * DAY_MS) return null;
  if (saved.kind === 'friend' && !checkHandle(saved.value)) return { kind: 'friend', value: cleanHandle(saved.value), at };
  if (['group', 'template'].includes(saved.kind) && !checkCode(saved.value)) return { kind: saved.kind, value: cleanCode(saved.value), at };
  return null;
};
