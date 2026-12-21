/* ---------- #group/<id>: one study group: check in, goals and tasks, the progress board ---------- */
import { esc, pageLayout, toast } from '../ui.js';
import { nice, today } from '../dates.js';
import { duration } from '../focus.js';
import { summaryLine } from '../social.js';
import { CHECKIN_MINUTES, ROLE_LABELS, canRemove, checkinText, itemDone, kindLabel, kindNames, latestCheckin, peopleCount, weekMinutes, youAre } from '../groups.js';
import { currentUser } from '../features/cloud.js';
import { cardView } from '../features/social-ui.js';
import { checkIn, groupPage, loadGroup, poke, setRole, tickItem } from '../features/groups.js';
import { openAddItem, openCloseGroup, openEditGroup, openGroupShare, openLeaveGroup, openRemoveItem, openRemoveMember } from '../features/groups-ui.js';

const checkinSection = (group, me, day) => {
  const mine = latestCheckin(me?.checkins ?? [], day);
  const todays = mine?.day === day ? mine : null;
  const chosen = todays?.minutes ?? 60;
  return `
    <section class="settings-section" aria-labelledby="checkin-heading">
      <h2 class="section-label" id="checkin-heading">Check in today</h2>
      <p class="section-note" data-testid="my-checkin">${todays ? `You checked in: ${esc(checkinText(todays, day))}${todays.note ? ` · ${esc(todays.note)}` : ''}` : 'Tell the group how today went. It shows in every group you’re in.'}</p>
      <form class="card checkin-form" id="checkin-form">
        <div class="field">
          <label for="checkin-minutes">How long did you study?</label>
          <select id="checkin-minutes" name="minutes">
            ${CHECKIN_MINUTES.map(minutes => `<option value="${minutes}"${minutes === chosen ? ' selected' : ''}>${minutes ? esc(duration(minutes)) : 'Didn’t study today'}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="checkin-note">A note (optional)</label>
          <input id="checkin-note" name="note" type="text" maxlength="140" autocomplete="off" value="${esc(todays?.note ?? '')}" placeholder="Finished Unit 3 of Maths">
        </div>
        <button type="submit" class="btn primary" id="check-in">${todays ? 'Update check-in' : 'Check in'}</button>
      </form>
    </section>`;
};

const itemsSection = (group, myId) => {
  const leader = group.role !== 'member';
  const rows = group.items
    .map(item => {
      const done = item.done.includes(myId);
      const meta = [item.kind === 'goal' ? 'Goal' : 'Task', item.due ? `by ${nice(item.due)}` : '', itemDone(item, group.members.length)].filter(Boolean).join(' · ');
      return `<li class="group-item${done ? ' is-done' : ''}" data-testid="group-item">
        <label class="choice group-item-tick" for="tick-${esc(item.id)}">
          <input type="checkbox" id="tick-${esc(item.id)}" data-tick="${esc(item.id)}"${done ? ' checked' : ''}>
          <span class="group-item-title">${esc(item.title)}</span>
        </label>
        <span class="group-item-meta">${esc(meta)}</span>
        ${item.mine || leader ? `<button type="button" class="link-btn danger group-item-remove" data-group="remove-item" data-id="${esc(item.id)}" aria-label="Remove ${esc(item.title)}">Remove</button>` : ''}
      </li>`;
    })
    .join('');
  return `
    <section class="settings-section" aria-labelledby="items-heading">
      <div class="section-head">
        <h2 class="section-label" id="items-heading">Goals and tasks</h2>
        <button type="button" class="btn small" id="add-item" data-group="add-item">Add a goal or task</button>
      </div>
      ${rows ? `<ul class="group-items">${rows}</ul>` : '<p class="section-note">Nothing yet. Add a goal everyone works towards, like “Finish Unit 3 by Friday”.</p>'}
    </section>`;
};

const memberRow = (group, person, myId, day) => {
  const isMe = person.id === myId;
  const checkin = latestCheckin(person.checkins, day);
  const ticks = group.items.filter(item => item.done.includes(person.id)).length;
  const lines = [
    checkinText(checkin, day) + (checkin?.note ? ` · ${checkin.note}` : ''),
    `This week: ${duration(weekMinutes(person.checkins, day))}${group.items.length ? ` · Ticked ${ticks} of ${group.items.length}` : ''}`,
    summaryLine(person.card),
  ].filter(Boolean);
  const actions = [];
  if (!isMe) {
    actions.push(
      person.nudged
        ? '<button type="button" class="btn small" disabled>Nudged today</button>'
        : `<button type="button" class="btn small" data-group="nudge" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Nudge</button>`,
    );
  }
  if (group.role === 'owner' && !isMe) {
    actions.push(
      person.role === 'admin'
        ? `<button type="button" class="btn small" data-group="make-member" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Make member</button>`
        : `<button type="button" class="btn small" data-group="make-admin" data-id="${esc(person.id)}" data-name="${esc(person.name)}">Make admin</button>`,
    );
  }
  if (!isMe && canRemove(group.role, person.role)) actions.push(`<button type="button" class="link-btn danger" data-group="remove-member" data-id="${esc(person.id)}">Remove</button>`);
  const shared = cardView(person.card);
  return `<li class="member card" data-testid="member">
    <div class="member-head">
      <span class="person-text"><span class="person-name">${esc(person.name)}${isMe ? ' (you)' : ''}</span><span class="person-handle">@${esc(person.handle)}</span></span>
      ${person.role !== 'member' ? `<span class="badge">${esc(ROLE_LABELS[person.role])}</span>` : ''}
    </div>
    ${lines.map(line => `<p class="member-line">${esc(line)}</p>`).join('')}
    ${actions.length ? `<div class="person-actions">${actions.join('')}</div>` : ''}
    ${shared ? `<details class="member-shared"><summary>What ${isMe ? 'you share' : 'they share'} with the group</summary><div class="share-card">${shared}</div></details>` : ''}
  </li>`;
};

const content = (group, myId) => {
  const day = today();
  const me = group.members.find(person => person.id === myId);
  return `
    <p class="section-note" data-testid="group-meta">${esc(kindLabel(group.kind))} · ${peopleCount(group.members.length)} · ${youAre(group.role)}</p>
    ${group.about ? `<p class="section-note group-about">${esc(group.about)}</p>` : ''}
    <div class="invite card">
      <span class="invite-label">Invite code</span>
      <code class="invite-code" data-testid="invite-code">${esc(group.code)}</code>
      <button type="button" class="btn small" data-group="copy-code">Copy code</button>
      <span class="field-hint invite-hint">Friends join from Groups → Join with a code.</span>
    </div>
    ${checkinSection(group, me, day)}
    ${itemsSection(group, myId)}
    <section class="settings-section" aria-labelledby="board-heading">
      <h2 class="section-label" id="board-heading">Progress board</h2>
      <ul class="members">${group.members.map(person => memberRow(group, person, myId, day)).join('')}</ul>
    </section>
    <section class="settings-section" aria-labelledby="my-share-heading">
      <h2 class="section-label" id="my-share-heading">What you share here</h2>
      <p class="section-note" data-testid="my-group-share">You share ${esc(kindNames(group.share))} with this group.</p>
      <div class="tt-actions group-own-actions">
        <button type="button" class="btn" id="change-group-share" data-group="share">Change what I share</button>
        ${group.role !== 'member' ? '<button type="button" class="btn" id="edit-group" data-group="edit">Edit group</button>' : ''}
      </div>
      <p class="account-remove">
        <button type="button" class="link-btn danger" id="leave-group" data-group="leave">Leave group</button>
        ${group.role === 'owner' ? '<span class="share-muted" aria-hidden="true"> · </span><button type="button" class="link-btn danger" id="close-group" data-group="close">Close group</button>' : ''}
      </p>
    </section>
    <p><a class="link-btn" href="#groups">Back to Groups</a></p>`;
};

const body = id => {
  if (!currentUser()) return '<p class="section-note">Sign in to see your groups. <a class="link-btn" href="#groups">Go to Groups</a></p>';
  const entry = groupPage(id);
  if (!entry || entry.status === 'loading') return '<p class="section-note" role="status">Loading…</p>';
  if (entry.status === 'error' || !entry.group) return `<p class="section-note" data-testid="group-error">${esc(entry.error ?? 'This group couldn’t be shown.')}</p><p><a class="link-btn" href="#groups">Back to Groups</a></p>`;
  return content(entry.group, currentUser().id);
};

const copy = async code => {
  try {
    await navigator.clipboard.writeText(code);
    toast(`Copied ${code}`);
  } catch {
    toast(`The invite code is ${code}`);
  }
};

export default {
  title: (state, [id] = []) => groupPage(id)?.group?.name ?? 'Group',
  iconName: 'groups',
  render: (state, [id = ''] = []) => pageLayout({ title: groupPage(id)?.group?.name ?? 'Group', iconName: 'groups' }, body(id)),
  mount: (root, [id = ''] = []) => {
    if (currentUser()) loadGroup(id);
    const group = () => groupPage(id)?.group;
    const run = (work, done) =>
      work()
        .then(() => done && toast(done))
        .catch(error => toast(error.message))
        .finally(() => window.dispatchEvent(new Event('padhai:redraw')));

    root.addEventListener('submit', event => {
      if (event.target.id !== 'checkin-form') return;
      event.preventDefault();
      const form = event.target;
      const minutes = Number(form.elements.minutes.value);
      const button = form.querySelector('#check-in');
      button.disabled = true;
      run(() => checkIn(minutes, form.elements.note.value.trim()), minutes ? `Checked in: ${duration(minutes)} today` : 'Checked in');
    });
    root.addEventListener('change', event => {
      const item = event.target.closest('[data-tick]')?.dataset.tick;
      if (!item) return;
      event.target.disabled = true;
      run(() => tickItem(item, event.target.checked), event.target.checked ? 'Ticked off' : 'Unticked');
    });
    root.addEventListener('click', event => {
      const target = event.target.closest('[data-group]');
      const current = group();
      if (!target || !current) return;
      const action = target.dataset.group;
      const personId = target.dataset.id;
      const person = current.members.find(item => item.id === personId);
      if (action === 'copy-code') return copy(current.code);
      if (action === 'add-item') return openAddItem(current);
      if (action === 'remove-item') return openRemoveItem(current.items.find(item => item.id === personId));
      if (action === 'share') return openGroupShare(current);
      if (action === 'edit') return openEditGroup(current);
      if (action === 'leave') return openLeaveGroup(current);
      if (action === 'close') return openCloseGroup(current);
      if (action === 'remove-member' && person) return openRemoveMember(current, person);
      target.disabled = true;
      if (action === 'nudge') return run(() => poke(current.id, personId), `Nudged ${target.dataset.name}`);
      if (action === 'make-admin') return run(() => setRole(current.id, personId, 'admin'), `${target.dataset.name} is an admin now`);
      if (action === 'make-member') return run(() => setRole(current.id, personId, 'member'), `${target.dataset.name} is a member now`);
    });
  },
};
