/* ---------- #friend/<id>: what one person shares with you ---------- */
import { currentVisit, esc, pageLayout, redrawWhenFree, toast } from '../ui.js';
import { ago, summaryLine } from '../social.js';
import { avatar } from '../features/people-ui.js';
import { currentUser } from '../features/cloud.js';
import { answerRequest, askFriend, getFriend, socialVersion, unfriend } from '../features/social.js';
import { bindCheers, cardView, cheerButton, openBlock, openReport, openUnfriend } from '../features/social-ui.js';

// Fetched once per visit to the page (its own redraws reuse it), and again after any friends
// action; only the newest answer is used
const cache = new Map(); // id → { status: 'loading' | 'ready' | 'error', person, error, at, version, visit, ticket, pending }
let fetches = 0;

const fetchPerson = id => {
  const known = cache.get(id);
  if (known && (known.pending || (known.version === socialVersion() && known.visit === currentVisit()))) return;
  const asked = socialVersion();
  const visit = currentVisit();
  const ticket = ++fetches;
  cache.set(id, { ...known, status: known?.person ? 'ready' : 'loading', at: Date.now(), version: asked, visit, ticket, pending: true });
  const settle = entry => {
    if (cache.get(id)?.ticket !== ticket) return false;
    cache.set(id, { ...entry, at: Date.now(), version: asked, visit, ticket, pending: false });
    return true;
  };
  getFriend(id)
    .then(person => settle({ status: 'ready', person }))
    .catch(error => settle({ status: 'error', error: error.message }))
    .then(settled => settled && redrawWhenFree(() => location.hash === `#friend/${id}`));
};

const STATUS = {
  friends: 'Friends',
  none: 'Not friends yet',
  sent: 'You asked them to be friends',
  received: 'They asked to be friends',
  me: 'This is you',
};

const actions = person => {
  if (person.status === 'me') return '<a class="link-btn" href="#sharing">Choose who sees what</a>';
  const main = {
    none: '<button type="button" class="btn primary" data-friend="ask">Send friend request</button>',
    received: '<button type="button" class="btn primary" data-friend="accept">Accept request</button>',
    sent: '<button type="button" class="btn" data-friend="cancel">Cancel request</button>',
    friends: `${cheerButton(person, { size: '', id: 'cheer-person' })} <button type="button" class="btn" data-friend="unfriend" id="unfriend">Unfriend</button>`,
  }[person.status] ?? '';
  return `
    ${main}
    <span class="person-head-links">
      <button type="button" class="link-btn danger" data-friend="block" id="block-person">Block</button>
      <span class="share-muted" aria-hidden="true"> · </span>
      <button type="button" class="link-btn danger" data-friend="report" id="report-person">Report</button>
    </span>`;
};

const body = id => {
  if (!currentUser()) return '<p class="section-note">Sign in to see your friends. <a class="link-btn" href="#friends">Go to Friends</a></p>';
  const entry = cache.get(id);
  if (!entry || entry.status === 'loading') return '<p class="section-note" role="status">Loading…</p>';
  if (entry.status === 'error') return `<p class="section-note" data-testid="friend-error">${esc(entry.error)}</p><p><a class="link-btn" href="#friends">Back to Friends</a></p>`;
  const { person } = entry;
  const shown = cardView(person.card, { board: true });
  const updated = person.at ? ` · Updated ${esc(ago(person.at))}` : '';
  return `
    <section class="card person-head" aria-label="${esc(person.name)}">
      ${avatar(person, 'xl')}
      <div class="person-head-text">
        <p class="section-note" data-testid="friend-status">@${esc(person.handle)} · ${esc(STATUS[person.status])}${updated}</p>
        ${summaryLine(person.card) ? `<p class="person-summary">${esc(summaryLine(person.card))}</p>` : ''}
      </div>
      <div class="person-head-actions">${actions(person)}</div>
    </section>
    <div class="board" data-testid="friend-card">
      ${shown || `<section class="card share-empty-card"><p class="section-note share-empty" data-testid="friend-shares-nothing">${esc(person.name)} isn’t sharing anything with you right now, and that’s fine.</p></section>`}
    </div>
    <p><a class="link-btn" href="#friends">Back to Friends</a></p>`;
};

export default {
  title: (state, [id] = []) => cache.get(id)?.person?.name ?? 'Friend',
  iconName: 'friends',
  render: (state, [id = ''] = []) => {
    const name = cache.get(id)?.person?.name ?? 'Friend';
    return pageLayout({ title: name, iconName: 'friends' }, body(id));
  },
  mount: (root, [id = ''] = []) => {
    if (currentUser()) fetchPerson(id);
    // Shown as cheered at once; the next fetch confirms it
    bindCheers(root, () => {
      const entry = cache.get(id);
      if (entry?.person) cache.set(id, { ...entry, person: { ...entry.person, cheered: true } });
    });
    root.addEventListener('click', event => {
      const action = event.target.closest('[data-friend]')?.dataset.friend;
      const person = cache.get(id)?.person;
      if (!action || !person) return;
      if (action === 'unfriend') return openUnfriend(person);
      if (action === 'block') return openBlock(person);
      if (action === 'report') return openReport(person);
      const run = {
        ask: () => askFriend(person.id).then(status => toast(status === 'friends' ? `You and ${person.name} are friends now` : `Sent a friend request to ${person.name}`)),
        accept: () => answerRequest(person.id, true).then(() => toast(`You and ${person.name} are friends now`)),
        cancel: () => unfriend(person.id).then(() => toast(`Cancelled your request to ${person.name}`)),
      }[action];
      if (!run) return;
      event.target.disabled = true;
      run()
        .catch(error => toast(error.message))
        .finally(() => {
          fetchPerson(id);
        });
    });
  },
};

