/* ---------- Who sees what: sharing choices, a live preview, the profile, delete everything ---------- */
import { esc, pageLayout } from '../ui.js';
import { today } from '../dates.js';
import { AUDIENCES, KINDS, buildCard, readShare, visibleTo } from '../social.js';
import { cloudReady, currentUser } from '../features/cloud.js';
import { loadSocial, setShare, socialState } from '../features/social.js';
import { cardView, openForget, openProfileDialog } from '../features/social-ui.js';

const TITLE = 'Who sees what';
const HELP = 'For each kind of data, choose Only me, Friends or Everyone. Everyone means anyone who knows your handle. Your notes, task names and journal are never shared.';

// Which preview is showing: what a friend sees, or what anyone with your handle sees
let previewWho = 'friend';

const choices = share =>
  KINDS.map(
    kind => `
      <fieldset class="share-kind" data-testid="share-${kind.key}">
        <legend class="share-kind-label">${esc(kind.label)}</legend>
        <p class="field-hint">${esc(kind.hint)}</p>
        <div class="segmented">
          ${AUDIENCES.map(
            item => `<label class="segment" for="share-${kind.key}-${item.value}"><input class="sr-only" type="radio" id="share-${kind.key}-${item.value}" name="share-${kind.key}" value="${item.value}" data-kind="${kind.key}"${share[kind.key] === item.value ? ' checked' : ''}><span>${esc(item.label)}</span></label>`,
          ).join('')}
        </div>
      </fieldset>`,
  ).join('');

const preview = (state, share) => {
  const profile = socialState().profile;
  const name = profile?.name || String(state.prefs.name ?? '').trim() || 'You';
  const shown = cardView(visibleTo(buildCard(state, today()), share, previewWho));
  const nothing = state.example
    ? 'You’re looking at example data, so nothing is shared. Friends see your card once you start with your own.'
    : `${previewWho === 'friend' ? 'A friend' : 'Someone with your handle'} sees your name and handle, and nothing else.`;
  return `
    <div class="chips" role="group" aria-label="Preview as">
      <button type="button" class="chip" data-preview="friend" aria-pressed="${previewWho === 'friend'}">A friend</button>
      <button type="button" class="chip" data-preview="everyone" aria-pressed="${previewWho === 'everyone'}">Anyone with your handle</button>
    </div>
    <div class="card share-card" data-testid="share-preview" aria-live="polite">
      <p class="share-who"><strong>${esc(name)}</strong>${profile ? ` <span class="share-muted">@${esc(profile.handle)}</span>` : ''}</p>
      ${shown && !state.example ? shown : `<p class="section-note share-empty" data-testid="preview-empty">${esc(nothing)}</p>`}
    </div>`;
};

const accountPart = () => {
  if (!cloudReady()) return '';
  if (!currentUser()) {
    return `<section class="settings-section" aria-labelledby="sharing-profile-heading">
      <h2 class="section-label" id="sharing-profile-heading">Your profile</h2>
      <p class="section-note">Sign in and set up a profile on the <a class="link-btn" href="#friends">Friends page</a> to share. Your choices here are saved and used then.</p>
    </section>`;
  }
  const social = socialState();
  const profile = social.status === 'ready' ? social.profile : null;
  return `
    <section class="settings-section" aria-labelledby="sharing-profile-heading">
      <h2 class="section-label" id="sharing-profile-heading">Your profile</h2>
      ${
        profile
          ? `<p class="section-note" data-testid="sharing-profile">Friends see you as <strong>${esc(profile.name)}</strong>, <strong>@${esc(profile.handle)}</strong>.</p>
             <div class="tt-actions share-profile-actions"><button type="button" class="btn" id="edit-profile" data-sharing="profile">Change name or handle</button></div>`
          : social.status === 'ready'
            ? '<p class="section-note">You haven’t set up a profile yet. Do it on the <a class="link-btn" href="#friends">Friends page</a>.</p>'
            : '<p class="section-note" role="status">Loading…</p>'
      }
    </section>
    <section class="settings-section" aria-labelledby="forget-heading">
      <h2 class="section-label" id="forget-heading">Delete everything about me</h2>
      <p class="section-note">Deletes your profile, friends, requests, blocks and the copy saved in your account. This device keeps its data.</p>
      <p class="account-remove"><button type="button" class="link-btn danger" id="forget-me" data-sharing="forget">Delete everything about me</button></p>
    </section>`;
};

export default {
  title: TITLE,
  iconName: 'friends',
  render: state => {
    const share = readShare(state.prefs.share);
    return pageLayout(
      { title: TITLE, iconName: 'friends', help: HELP },
      `<div class="share-layout">
        <div class="share-main">
          <section class="settings-section" aria-labelledby="choices-heading">
            <h2 class="section-label" id="choices-heading">Choose for each kind</h2>
            <div class="share-kinds">${choices(share)}</div>
            <p class="section-note">In a group, people see only what you ticked for that group.</p>
          </section>
          ${accountPart()}
        </div>
        <section class="settings-section share-side" aria-labelledby="preview-heading">
          <h2 class="section-label" id="preview-heading">What others see</h2>
          ${preview(state, share)}
        </section>
      </div>`,
    );
  },
  mount: root => {
    loadSocial();
    root.addEventListener('change', event => {
      const input = event.target.closest('input[data-kind]');
      if (input) setShare(input.dataset.kind, input.value);
    });
    root.addEventListener('click', event => {
      const who = event.target.closest('[data-preview]')?.dataset.preview;
      if (who) {
        previewWho = who;
        window.dispatchEvent(new Event('padhai:redraw'));
        return;
      }
      const action = event.target.closest('[data-sharing]')?.dataset.sharing;
      if (action === 'profile') openProfileDialog();
      else if (action === 'forget') openForget();
    });
  },
};
