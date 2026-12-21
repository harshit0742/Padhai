/* ---------- Friends: your handle, requests, friends, sent requests and blocked people ---------- */
import { esc, illustration, pageLayout, toast } from '../ui.js';
import { summaryLine } from '../social.js';
import { cloudReady, currentUser } from '../features/cloud.js';
import { openSignIn } from '../features/account-ui.js';
import { answerRequest, loadSocial, socialState, unblock, unfriend } from '../features/social.js';
import { openAddFriend, openProfileDialog } from '../features/social-ui.js';

const TITLE = 'Friends';
const HELP = 'Friends keep each other going. They see only what you choose to share, never your notes or task names.';

const emptyCard = (text, note = '', testId = 'friends-empty') => `
  <section class="card empty-state" data-testid="${testId}">
    ${illustration()}
    <p class="empty-text">${esc(text)}</p>
    ${note ? `<p class="empty-note">${note}</p>` : ''}
  </section>`;

const personText = person => `
  <span class="person-name">${esc(person.name)}</span>
  <span class="person-handle">@${esc(person.handle)}</span>`;

const section = (id, heading, body, count) => `
  <section class="settings-section" aria-labelledby="${id}-heading" data-testid="${id}">
    <h2 class="section-label" id="${id}-heading">${esc(heading)}${count ? ` <span class="chip-count">${count}</span>` : ''}</h2>
    ${body}
  </section>`;

const signedInContent = social => {
  const { profile, friends, incoming, outgoing, blocked } = social;
  const parts = [
    `<p class="section-note profile-line" data-testid="my-handle">You’re <strong>@${esc(profile.handle)}</strong>. Give friends your handle so they can add you. <a class="link-btn" href="#sharing" id="open-sharing">Who sees what</a></p>`,
  ];
  if (incoming.length) {
    parts.push(
      section(
        'requests',
        'Friend requests',
        `<ul class="people">${incoming
          .map(
            person => `<li class="person" data-testid="request">
              <span class="person-text">${personText(person)}</span>
              <span class="person-actions">
                <button type="button" class="btn small" data-social="accept" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Accept</button>
                <button type="button" class="btn small" data-social="decline" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Decline</button>
              </span>
            </li>`,
          )
          .join('')}</ul>`,
        incoming.length,
      ),
    );
  }
  parts.push(
    friends.length
      ? section(
          'friend-list',
          'Your friends',
          `<ul class="people">${friends
            .map(
              person => `<li class="person" data-testid="friend">
                <a class="person-link" href="#friend/${esc(person.id)}">
                  <span class="person-text">${personText(person)}</span>
                  <span class="person-summary">${esc(summaryLine(person.card) || 'Not sharing anything with you yet')}</span>
                </a>
              </li>`,
            )
            .join('')}</ul>`,
          friends.length,
        )
      : emptyCard('No friends yet. Add a friend by their handle, or give them yours.', `Your handle is <strong>@${esc(profile.handle)}</strong>.`),
  );
  if (outgoing.length) {
    parts.push(
      section(
        'sent',
        'Requests you sent',
        `<ul class="people">${outgoing
          .map(
            person => `<li class="person" data-testid="sent-request">
              <span class="person-text">${personText(person)}<span class="person-summary">Waiting for them to accept</span></span>
              <span class="person-actions"><button type="button" class="btn small" data-social="cancel" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Cancel request</button></span>
            </li>`,
          )
          .join('')}</ul>`,
      ),
    );
  }
  if (blocked.length) {
    parts.push(`
      <details class="people-blocked" data-testid="blocked">
        <summary>People you blocked (${blocked.length})</summary>
        <ul class="people">${blocked
          .map(
            person => `<li class="person">
              <span class="person-text">${personText(person)}</span>
              <span class="person-actions"><button type="button" class="btn small" data-social="unblock" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Unblock</button></span>
            </li>`,
          )
          .join('')}</ul>
      </details>`);
  }
  return parts.join('');
};

const view = () => {
  if (!cloudReady()) return { content: emptyCard('Friends need an account, and accounts aren’t set up on this copy of Padhai yet.', 'Everything else works and stays on this device.', 'friends-not-set-up') };
  if (!currentUser()) {
    return {
      action: { label: 'Sign in', id: 'friends-sign-in' },
      content: emptyCard(
        'Sign in to add friends who keep you on track.',
        'Friends see only what you choose, like your streak or syllabus progress. Your marks stay private unless you share them.',
        'friends-signed-out',
      ),
    };
  }
  const social = socialState();
  if (social.status !== 'ready' || social.userId !== currentUser().id) {
    if (social.status === 'error') {
      return {
        content: `<section class="card empty-state" data-testid="friends-error">
          <p class="empty-text">${esc(social.error)}</p>
          <button type="button" class="btn" data-social="retry">Try again</button>
        </section>`,
      };
    }
    return { content: '<p class="section-note" role="status" data-testid="friends-loading">Loading your friends…</p>' };
  }
  if (!social.profile) {
    return {
      action: { label: 'Set up my profile', id: 'set-up-profile' },
      content: emptyCard('Choose a handle so friends can add you.', 'You pick exactly what friends see. Nothing is shared until you say so.', 'friends-no-profile'),
    };
  }
  return { action: { label: 'Add a friend', id: 'add-friend' }, content: signedInContent(social) };
};

const ACTIONS = {
  accept: (id, name) => answerRequest(id, true).then(() => toast(`You and ${name} are friends now`)),
  decline: (id, name) => answerRequest(id, false).then(() => toast(`Declined ${name}’s request`)),
  cancel: (id, name) => unfriend(id).then(() => toast(`Cancelled your request to ${name}`)),
  unblock: (id, name) => unblock(id).then(() => toast(`Unblocked ${name}`)),
};

export default {
  title: TITLE,
  iconName: 'friends',
  render: () => {
    const { action, content } = view();
    return pageLayout({ title: TITLE, iconName: 'friends', help: HELP, action }, content);
  },
  mount: root => {
    loadSocial();
    root.addEventListener('click', event => {
      const target = event.target.closest('[data-action], [data-social]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'friends-sign-in') return openSignIn();
      if (action === 'set-up-profile') return openProfileDialog();
      if (action === 'add-friend') return openAddFriend();
      const social = target.dataset.social;
      if (social === 'retry') return loadSocial({ force: true });
      if (!ACTIONS[social]) return;
      target.disabled = true;
      ACTIONS[social](target.dataset.id, target.dataset.name)
        .catch(error => toast(error.message))
        .finally(() => window.dispatchEvent(new Event('padhai:redraw')));
    });
  },
};
