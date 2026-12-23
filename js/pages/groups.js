/* ---------- Groups: your study groups and nudges you got ---------- */
import { esc, illustration, pageLayout, section } from '../ui.js';
import { avatar, groupCover } from '../features/people-ui.js';
import { ago } from '../social.js';
import { kindLabel, peopleCount, youAre } from '../groups.js';
import { cloudReady, currentUser } from '../features/cloud.js';
import { openSignIn } from '../features/account-ui.js';
import { loadSocial, socialState } from '../features/social.js';
import { openProfileDialog } from '../features/social-ui.js';
import { groupsState, loadGroups } from '../features/groups.js';
import { openCreateGroup, openJoinGroup } from '../features/groups-ui.js';
import { inviteNote, takeInvite } from '../features/invite.js';

const TITLE = 'Groups';
const HELP = 'Study groups with shared goals, daily check-ins and gentle nudges. Each group sees only what you agree to share with it.';

const emptyCard = (text, note = '', testId = 'groups-empty') => `
  <section class="card empty-state" data-testid="${testId}">
    ${illustration()}
    <p class="empty-text">${esc(text)}</p>
    ${note ? `<p class="empty-note">${note}</p>` : ''}
  </section>`;

const JOIN = '<button type="button" class="btn" id="join-group" data-action="join-group">Join with a code</button>';

const groupTile = group => `
  <li data-testid="group">
    <a class="card group-tile" href="#group/${esc(group.id)}">
      ${groupCover(group)}
      <span class="group-tile-text">
        <span class="group-tile-name">${esc(group.name)}</span>
        <span class="person-summary">${esc(kindLabel(group.kind))}</span>
        <span class="person-summary">${peopleCount(group.members)} · ${youAre(group.role)}</span>
      </span>
    </a>
  </li>`;

const listContent = ({ groups, pokes }) => {
  const parts = [];
  if (pokes.length) {
    parts.push(
      section(
        { title: 'Nudges for you', id: 'nudges-heading', testId: 'nudges' },
        `<ul class="people">${pokes
          .map(
            poke => `<li class="person nudge">
              ${avatar({ id: poke.handle, name: poke.name })}
              <span class="person-main">
                <span class="person-text"><span class="person-name">${esc(poke.name)}</span> nudged you in <a class="link-btn" href="#group/${esc(poke.gid)}">${esc(poke.group)}</a></span>
                <span class="person-summary">${esc(ago(poke.at))}. Time for a study session?</span>
              </span>
            </li>`,
          )
          .join('')}</ul>`,
      ),
    );
  }
  parts.push(
    groups.length
      ? `<section class="group-list" aria-labelledby="group-list-heading">
          <h2 class="section-label" id="group-list-heading">Your groups <span class="chip-count">${groups.length}</span></h2>
          <ul class="group-grid">${groups.map(groupTile).join('')}</ul>
        </section>`
      : emptyCard('No groups yet. Start one for exam prep and check in together each day.', 'Or join a friend’s group with its invite code.'),
  );
  return parts.join('');
};

const view = () => {
  if (!cloudReady()) return { content: emptyCard('Groups need an account, and accounts aren’t set up on this copy of Padhai yet.', 'Everything else works and stays on this device.', 'groups-not-set-up') };
  if (!currentUser()) {
    return {
      action: { label: 'Sign in', id: 'groups-sign-in' },
      content: inviteNote('group', 'sign-in') + emptyCard('Sign in to study with a group.', 'Groups share goals, check in each day and nudge each other, seeing only what each person agrees to.', 'groups-signed-out'),
    };
  }
  const social = socialState();
  if (social.status === 'error' && social.userId === currentUser().id) {
    return { content: `<section class="card empty-state" data-testid="groups-error"><p class="empty-text">${esc(social.error)}</p><button type="button" class="btn" data-action="retry">Try again</button></section>` };
  }
  if (social.status !== 'ready' || social.userId !== currentUser().id) return { content: '<p class="section-note" role="status">Loading your groups…</p>' };
  if (!social.profile) {
    return {
      action: { label: 'Set up my profile', id: 'set-up-profile' },
      content: inviteNote('group', 'profile') + emptyCard('Groups use your Padhai profile. Choose a handle first.', 'You pick exactly what is shared. Nothing is shared until you say so.', 'groups-no-profile'),
    };
  }
  const list = groupsState();
  if (list.status === 'error' && !list.loadedAt) {
    return { content: `<section class="card empty-state" data-testid="groups-error"><p class="empty-text">${esc(list.error)}</p><button type="button" class="btn" data-action="retry">Try again</button></section>` };
  }
  if (list.status !== 'ready') return { action: { label: 'Create a group', id: 'start-group' }, content: '<p class="section-note" role="status">Loading your groups…</p>' };
  return { action: { label: 'Create a group', id: 'start-group' }, tools: JOIN, content: listContent(list) };
};

export default {
  title: TITLE,
  iconName: 'groups',
  render: () => {
    const { action, tools, content } = view();
    return pageLayout({ title: TITLE, iconName: 'groups', help: HELP, action, tools }, content);
  },
  mount: root => {
    loadSocial();
    if (socialState().profile) loadGroups();
    // An invite link opens Join a group with its code, and looks the group up (joining is still a press away)
    const social = socialState();
    if (currentUser() && social.status === 'ready' && social.userId === currentUser().id && social.profile) {
      setTimeout(() => {
        const invite = root.isConnected && takeInvite('group');
        if (invite) openJoinGroup({ code: invite.value });
      });
    }
    root.addEventListener('click', event => {
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action === 'groups-sign-in') openSignIn();
      else if (action === 'set-up-profile') openProfileDialog();
      else if (action === 'start-group') openCreateGroup();
      else if (action === 'join-group') openJoinGroup();
      else if (action === 'retry') {
        loadSocial({ force: true });
        loadGroups({ force: true });
      }
    });
  },
};
