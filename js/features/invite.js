/* ---------- invite: Invite a friend, group invite links and published template links ----------
   Opening <site>#friends?add=riya_k keeps the invite on this device (padhai-v2-invite) and tidies
   the address to #friends. Friends and Groups then open Add a friend or Join a group filled in,
   once the visitor is signed in with a profile. <site>#templates?id=<code> waits the same way and
   opens the template once signed in. Nothing is sent until they press the button. */
import { INVITE_KEY, inviteMessage, inviteUrl, readInvite, readPending, routeQuery, withoutQuery } from '../invite.js';
import { dialog, esc, toast } from '../ui.js';
import { currentUser } from './cloud.js';

export const pendingInvite = () => {
  try {
    return readPending(localStorage.getItem(INVITE_KEY));
  } catch {
    return null;
  }
};

export const clearInvite = () => {
  try {
    localStorage.removeItem(INVITE_KEY);
  } catch {
    // Nothing to tidy
  }
};

/** Run before each render: an invite in the address is kept, and the address loses its '?…'. */
export const takeInviteFromAddress = () => {
  const page = withoutQuery(location.hash);
  if (page === location.hash || !/^#\/?(friends|groups|templates)$/.test(page)) return null;
  // #templates?t=… and ?open=… are read by the Templates page itself
  if (/templates$/.test(page) && !routeQuery(location.hash).has('id')) return null;
  const invite = readInvite(location.hash);
  if (invite) {
    try {
      localStorage.setItem(INVITE_KEY, JSON.stringify({ ...invite, at: Date.now() }));
    } catch {
      // Storage blocked: the page still opens; the invite just won't wait for a sign-in
    }
  }
  history.replaceState(history.state, '', `${location.pathname}${location.search}${page}`);
  return invite;
};

/** A line for the signed-out or no-profile card, or ''. HTML: the handle is escaped. */
export const inviteNote = (kind, step) => {
  const invite = pendingInvite();
  if (invite?.kind !== kind) return '';
  if (kind === 'template') return '<p class="invite-note" data-testid="invite-note">Someone sent you a template. Sign in or create an account and Padhai opens it for you.</p>';
  const what = kind === 'friend' ? `<strong>@${esc(invite.value)}</strong> invited you to be friends.` : 'You were invited to a study group.';
  const next = step === 'profile' ? 'Choose a handle and Padhai opens the invite for you.' : 'Sign in or create an account and Padhai opens the invite for you.';
  return `<p class="invite-note" data-testid="invite-note">${what} ${next}</p>`;
};

/**
 * The invite for this page, if it's waiting and nothing else is open. It's forgotten once
 * handed over, so a redraw doesn't open it twice.
 */
export const takeInvite = kind => {
  const invite = pendingInvite();
  if (invite?.kind !== kind || document.querySelector('dialog[open]')) return null;
  clearInvite();
  return invite;
};

// On phones the share sheet (WhatsApp, Telegram…); on laptops, Copy
const canShare = () => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

const showLink = (text, url, template) =>
  dialog({
    title: template ? 'Your template link' : 'Your invite link',
    submitLabel: 'Done',
    body: `
      <p class="section-note dialog-note">${esc(text)}</p>
      <div class="field">
        <label for="invite-link">${template ? 'Template link' : 'Invite link'}</label>
        <input id="invite-link" type="text" readonly value="${esc(url)}">
        <p class="field-hint">Select the link and copy it into a message.</p>
      </div>`,
    mount: form => form.querySelector('#invite-link').select(),
    onSubmit: () => true,
  });

/** Share or copy a link. { kind: 'friend', value: handle, name }, { kind: 'group', value: code, group } or { kind: 'template', value: code, name }. */
export const shareInvite = async invite => {
  const url = inviteUrl(location.href, invite);
  const text = inviteMessage(invite);
  if (canShare()) {
    try {
      await navigator.share({ title: 'Padhai', text, url });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
      // Otherwise fall through to Copy
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`);
    toast(invite.kind === 'template' ? 'Copied the template link. Paste it in a message.' : invite.kind === 'friend' ? 'Copied your invite link. Paste it in a message to a friend.' : 'Copied the group’s invite link. Paste it in your group chat.');
  } catch {
    showLink(text, url, invite.kind === 'template');
  }
};

/** After signing in (say, from the confirmation email), go to the page an invite is waiting on. */
export const initInvites = () => {
  window.addEventListener('padhai:auth', () => {
    const invite = pendingInvite();
    if (!invite || !currentUser()) return;
    const page = { friend: '#friends', group: '#groups', template: '#templates' }[invite.kind];
    if (location.hash !== page) location.hash = page;
  });
};
