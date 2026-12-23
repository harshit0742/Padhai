/* ---------- Friends: your handle, requests, friends, sent requests and blocked people ---------- */
import { esc, illustration, pageLayout, section, toast } from '../ui.js';
import { avatar, friendTile, personText } from '../features/people-ui.js';
import { cloudReady, currentUser } from '../features/cloud.js';
import { openSignIn } from '../features/account-ui.js';
import { answerRequest, loadSocial, socialState, unblock, unfriend } from '../features/social.js';
import { cheersSection, openAddFriend, openProfileDialog } from '../features/social-ui.js';
import { inviteNote, shareInvite, takeInvite } from '../features/invite.js';

const TITLE = 'Friends';
const HELP = 'Friends keep each other going. They see only what you choose to share, never your notes or task names.';

const emptyCard = (text, note = '', testId = 'friends-empty') => `
  <section class="card empty-state" data-testid="${testId}">
    ${illustration()}
    <p class="empty-text">${esc(text)}</p>
    ${note ? `<p class="empty-note">${note}</p>` : ''}
  </section>`;

const personRow = (person, testId, actions, note = '') => `
  <li class="person" data-testid="${testId}">
    ${avatar(person)}
    <span class="person-main">${personText(person)}${note ? `<span class="person-summary">${esc(note)}</span>` : ''}</span>
    <span class="person-actions">${actions}</span>
  </li>`;

const button = (action, label, person, extra = '') =>
  `<button type="button" class="btn small${extra}" data-social="${action}" data-id="${esc(person.id)}" data-name="${esc(person.name)}">${esc(label)}</button>`;

const signedInContent = social => {
  const { profile, friends, incoming, outgoing, blocked, cheers = [] } = social;
  const parts = [
    `<p class="section-note profile-line" data-testid="my-handle">You’re <strong>@${esc(profile.handle)}</strong>. Give friends your handle so they can add you. <a class="link-btn" href="#sharing" id="open-sharing">Who sees what</a></p>`,
  ];
  if (incoming.length) {
    parts.push(
      section(
        { title: 'Friend requests', id: 'requests-heading', testId: 'requests', right: `<span class="chip-count">${incoming.length}</span>` },
        `<ul class="people">${incoming.map(person => personRow(person, 'request', button('accept', 'Accept', person, ' primary') + button('decline', 'Decline', person))).join('')}</ul>`,
      ),
    );
  }
  // Cheers from the last week; the empty note shows only once there's someone to cheer
  if (cheers.length || friends.length) {
    parts.push(section({ title: 'Cheers for you', id: 'cheers-heading', testId: 'cheers-section' }, cheersSection(cheers)));
  }
  parts.push(
    friends.length
      ? `<section class="friend-list" aria-labelledby="friend-list-heading" data-testid="friend-list">
          <h2 class="section-label" id="friend-list-heading">Your friends <span class="chip-count">${friends.length}</span></h2>
          <ul class="friend-grid">${friends.map(friendTile).join('')}</ul>
        </section>`
      : emptyCard('No friends yet. Add a friend by their handle, or give them yours.', `Your handle is <strong>@${esc(profile.handle)}</strong>.`),
  );
  if (outgoing.length) {
    parts.push(
      section(
        { title: 'Requests you sent', id: 'sent-heading', testId: 'sent' },
        `<ul class="people">${outgoing.map(person => personRow(person, 'sent-request', button('cancel', 'Cancel request', person), 'Waiting for them to accept')).join('')}</ul>`,
      ),
    );
  }
  if (blocked.length) {
    parts.push(`
      <details class="card people-blocked" id="blocked-people" data-testid="blocked">
        <summary>People you blocked (${blocked.length})</summary>
        <ul class="people">${blocked.map(person => personRow(person, 'blocked-person', button('unblock', 'Unblock', person))).join('')}</ul>
      </details>`);
  }
  return parts.join('');
};

const view = () => {
  if (!cloudReady()) return { content: emptyCard('Friends need an account, and accounts aren’t set up on this copy of Padhai yet.', 'Everything else works and stays on this device.', 'friends-not-set-up') };
  if (!currentUser()) {
    return {
      action: { label: 'Sign in', id: 'friends-sign-in' },
      content: inviteNote('friend', 'sign-in') + emptyCard(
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
      content: inviteNote('friend', 'profile') + emptyCard('Choose a handle so friends can add you.', 'You pick exactly what friends see. Nothing is shared until you say so.', 'friends-no-profile'),
    };
  }
  return {
    action: { label: 'Add a friend', id: 'add-friend' },
    tools: '<button type="button" class="btn" id="invite-friend" data-action="invite-friend">Invite a friend</button>',
    content: signedInContent(social),
  };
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
    const { action, tools, content } = view();
    return pageLayout({ title: TITLE, iconName: 'friends', help: HELP, action, tools }, content);
  },
  mount: root => {
    loadSocial();
    // An invite link opens Add a friend filled in, once there's a profile to send it from
    const social = socialState();
    if (currentUser() && social.status === 'ready' && social.userId === currentUser().id && social.profile) {
      setTimeout(() => {
        const invite = root.isConnected && takeInvite('friend');
        if (invite) openAddFriend({ handle: invite.value });
      });
    }
    root.addEventListener('click', event => {
      const target = event.target.closest('[data-action], [data-social]');
      if (!target) return;
      const action = target.dataset.action;
      if (action === 'friends-sign-in') return openSignIn();
      if (action === 'set-up-profile') return openProfileDialog();
      if (action === 'add-friend') return openAddFriend();
      if (action === 'invite-friend') {
        const { profile } = socialState();
        if (profile) shareInvite({ kind: 'friend', value: profile.handle, name: profile.name });
        return;
      }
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
